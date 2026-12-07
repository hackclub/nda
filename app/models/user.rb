class User < ApplicationRecord
  SLACK_ID_FORMAT = /\A[UW][A-Z0-9]{8,20}\z/

  has_many :nda_signatures, dependent: :destroy
  has_many :legacy_nda_imports, dependent: :destroy
  has_many :nda_signature_links, dependent: :destroy
  has_many :admin_actions, foreign_key: :admin_user_id, dependent: :restrict_with_exception,
    inverse_of: :admin_user

  normalizes :legal_first_name, :legal_last_name, with: -> { _1.squish }

  validates :hack_club_identity_id, presence: true, uniqueness: true
  validates :slack_id, presence: true, uniqueness: true, format: { with: SLACK_ID_FORMAT }
  with_options if: :signing_details_present? do
    validates :legal_first_name, :legal_last_name, :email, :birthdate, :address_line_1,
      :city, :region, :postal_code, :country, presence: true
    validates :email, format: { with: URI::MailTo::EMAIL_REGEXP }, length: { maximum: 254 }, allow_blank: true
    validates :country, inclusion: { in: Country::NAMES }, allow_blank: true
    validate :birthdate_is_in_the_past
  end

  before_validation do
    self.slack_id = slack_id.to_s.upcase
    self.email = email.to_s.strip.downcase.presence
    self.verified_email = verified_email.to_s.strip.downcase.presence
  end

  def self.admin_slack_ids
    ENV["ADMIN_SLACK_IDS"].to_s.upcase.split(",").map(&:strip).compact_blank
  end

  def admin_access? = admin? && self.class.admin_slack_ids.include?(slack_id)

  def legal_name
    [ legal_first_name, legal_last_name ].compact_blank.join(" ")
  end

  def default_legal_first_name
    legal_first_name.presence || first_name
  end

  def default_legal_last_name
    legal_last_name.presence || last_name
  end

  def display_name
    [ first_name, last_name ].compact_blank.join(" ").presence || slack_id
  end

  def signature_for_current_version
    nda_signatures.find_by(document_version: NdaDocument::VERSION)
  end

  # A current native signature beats a legacy one, and the member's own beats one a linked account holds.
  def reportable_nda_signature
    linked = nda_signature_links.select(:nda_signature_id)
    current = NdaSignature.approved.native.where(document_version: NdaDocument::VERSION)
    current.find_by(user_id: id) || current.where(id: linked).order(:signed_at).first ||
      NdaSignature.approved.legacy.where(user_id: id)
        .or(NdaSignature.approved.legacy.where(id: linked))
        .order(:signed_at).first
  end

  def age(on: Date.current)
    return unless birthdate

    on.year - birthdate.year - (([ on.month, on.day ] <=> [ birthdate.month, birthdate.day ]).negative? ? 1 : 0)
  end

  def location_for_pledge
    [ city, region, country ].compact_blank.join(", ")
  end

  private

  def signing_details_present?
    legal_first_name.present? || birthdate.present?
  end

  def birthdate_is_in_the_past
    errors.add(:birthdate, "must be in the past") if birthdate && birthdate >= Date.current
  end
end
