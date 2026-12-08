class Api::V1::BadgesController < ApplicationController
  BADGES = {
    "ndas" => [ "NDAs tracked", 1.hour, -> { NdaSignature.tracked_count } ],
    "requests" => [ "API requests (7d)", 5.minutes, -> { ApiRequestDay.total_since(7) } ]
  }.freeze

  def show
    label, ttl, count = BADGES.fetch(params[:name])
    value = Rails.cache.fetch([ "badge", params[:name] ], expires_in: ttl) { count.call }
    render json: {
      schemaVersion: 1, label: label, color: "ec3750", cacheSeconds: ttl.to_i,
      message: ActiveSupport::NumberHelper.number_to_delimited(value)
    }
  end
end
