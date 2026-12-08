class Admin::NdaSignaturesController < ApplicationController
  before_action :require_admin
  before_action :set_signature

  def update
    return approve_rejected_native if @signature.native?

    return redirect_to admin_root_path, alert: "Only legacy signatures can be force approved." unless @signature.legacy?
    return redirect_to admin_root_path, alert: "This signature is already approved." if @signature.approved?
    return redirect_to admin_root_path, alert: "A revoked signature cannot be force approved." if @signature.rejected?
    return redirect_to admin_root_path, alert: "A reason is required." if reason.blank?

    @signature.transaction do
      @signature.update!(verification_state: "approved", reviewed_by: current_user,
        reviewed_at: Time.current, review_note: reason)
      @signature.legacy_nda_import&.update!(state: "approved")
      audit!("force_approve")
    end
    SyncSignatureToAirtableJob.perform_later(@signature.id) if AirtableClient.configured?
    redirect_to admin_root_path, notice: "Approved #{@signature.user.slack_id}'s legacy NDA."
  end

  def destroy
    return redirect_to admin_root_path, alert: "A reason is required." if reason.blank?

    slack_id = @signature.user.slack_id
    @signature.transaction do
      audit!("destroy_signature", details: snapshot)
      @signature.legacy_nda_import&.destroy!
      @signature.destroy!
    end
    redirect_to admin_root_path, notice: "Destroyed #{slack_id}'s NDA record."
  end

  def sync
    return redirect_to admin_root_path, alert: "Only approved signatures can be synced." unless @signature.approved?
    return redirect_to admin_root_path, alert: "Airtable is not configured." unless AirtableClient.configured?

    SyncSignatureToAirtableJob.perform_later(@signature.id)
    audit!("sync_airtable")
    redirect_to admin_root_path, notice: "Queued Airtable sync for #{@signature.user.slack_id}."
  end

  def change_cosigner_email
    email = params[:cosigner_email].to_s.strip.downcase
    return redirect_to admin_root_path, alert: "A reason is required." if reason.blank?
    return redirect_to admin_root_path, alert: "Enter the new co-signer email." if email.blank?

    alert = @signature.with_lock do
      problem = cosigner_email_problem(email)
      next problem if problem

      previous = @signature.cosigner_email
      @signature.update!(cosigner_email: email)
      audit!("change_cosigner_email", details: { "previous_cosigner_email" => previous, "cosigner_email" => email })
      Cosignature.invite!(@signature)
      nil
    end
    return redirect_to admin_root_path, alert: alert if alert

    redirect_to admin_root_path,
      notice: "Changed #{@signature.user.slack_id}'s co-signer to #{email} and sent a fresh link. The old link no longer works."
  rescue ActiveRecord::RecordInvalid => error
    redirect_to admin_root_path, alert: error.record.errors.full_messages.to_sentence
  end

  private

  def approve_rejected_native
    unless @signature.rejected?
      return redirect_to admin_root_path, alert: "Only a rejected native recording can be force approved."
    end
    if @signature.transcript.blank?
      return redirect_to admin_root_path, alert: "A recording with no detected audio cannot be force approved."
    end
    return redirect_to admin_root_path, alert: "A reason is required." if reason.blank?

    awaiting_cosigner = @signature.requires_cosignature?
    @signature.transaction do
      @signature.update!(verification_state: awaiting_cosigner ? "awaiting_cosigner" : "approved",
        reviewed_by: current_user, reviewed_at: Time.current, review_note: reason)
      @signature.user.update!(current_nda_required_at: nil)
      audit!("force_sign", details: { "validation_score" => @signature.validation_score.to_s })
    end
    if awaiting_cosigner
      Cosignature.invite!(@signature)
    else
      SignatureCompletedJob.perform_later(@signature.id)
    end
    redirect_to admin_root_path, notice: "Approved #{@signature.user.slack_id}'s saved NDA recording."
  end

  def cosigner_email_problem(email)
    member_addresses = [ @signature.user.email, @signature.user.verified_email ].compact.map(&:downcase)
    if !@signature.awaiting_cosigner? || !@signature.cosignature_pending?
      "This NDA is not waiting on a co-signer."
    elsif email == @signature.cosigner_email
      "That is already the co-signer email."
    elsif email.in?(member_addresses)
      "The co-signer email cannot be the member's own address."
    end
  end

  def set_signature
    @signature = NdaSignature.includes(:user, :legacy_nda_import).find(params[:id])
  end

  def reason = params[:reason].to_s.strip

  def audit!(action, details: {})
    AdminAction.record!(admin: current_user, target_user: @signature.user, action:, subject: @signature,
      reason:, details:)
  end

  def snapshot
    {
      "signature_type" => @signature.signature_type,
      "document_version" => @signature.document_version,
      "verification_state" => @signature.verification_state,
      "airtable_record_id" => @signature.airtable_record_id
    }.compact
  end
end
