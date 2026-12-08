require "test_helper"

class Api::V1::BadgesControllerTest < ActionDispatch::IntegrationTest
  setup do
    AirtableNdaRecord.delete_all
    ApiRequestCounter.flush
    ApiRequestDay.delete_all
  end

  test "counts each signer once across signatures and the airtable cache" do
    create_signature(users(:one), signed_at: Time.current)
    create_legacy_signature(users(:two), legacy_signer_email: "Grace@Example.com ")
    [ "ada@example.com", "grace@example.com", "linus@example.com" ].each_with_index do |email, i|
      AirtableNdaRecord.create!(airtable_record_id: "rec#{i}", email: email, normalized_email: email, signed_at: 1.year.ago)
    end

    get "/api/v1/badges/ndas"

    assert_response :success
    assert_equal({
      "schemaVersion" => 1, "label" => "NDAs tracked", "color" => "ec3750",
      "cacheSeconds" => 3600, "message" => "3"
    }, response.parsed_body)
  end

  test "ignores signatures that are not approved" do
    create_signature(users(:one), signed_at: Time.current).update!(verification_state: "needs_review")

    get "/api/v1/badges/ndas"
    assert_equal "0", response.parsed_body["message"]
  end

  test "counts status requests from the last seven days" do
    ApiRequestDay.create!(day: Date.current - 7, count: 500)
    ApiRequestDay.create!(day: Date.current - 6, count: 1200)
    get "/api/v1/nda_status/U0123ABCDE"
    get "/api/v1/nda_status/bad"
    assert_nil ApiRequestDay.find_by(day: Date.current)
    ApiRequestCounter.flush

    get "/api/v1/badges/requests"

    assert_response :success
    assert_equal "API requests (7d)", response.parsed_body["label"]
    assert_equal "1,202", response.parsed_body["message"]
    assert_equal 2, ApiRequestDay.find_by(day: Date.current).count
  end

  test "a failed flush keeps its counts for the next one" do
    ApiRequestCounter.increment
    singleton = ApiRequestDay.singleton_class
    original = singleton.instance_method(:add)
    singleton.define_method(:add) { |_counts| raise ActiveRecord::ConnectionNotEstablished }
    begin
      assert_error_reported(ActiveRecord::ConnectionNotEstablished) { ApiRequestCounter.flush }
    ensure
      singleton.define_method(:add, original)
    end
    ApiRequestCounter.increment
    ApiRequestCounter.flush

    assert_equal 2, ApiRequestDay.find_by(day: Date.current).count
  end

  test "unknown badges are not found" do
    get "/api/v1/badges/users"
    assert_response :not_found
  end
end
