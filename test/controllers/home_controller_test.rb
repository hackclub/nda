require "test_helper"

class HomeControllerTest < ActionDispatch::IntegrationTest
  test "renders the landing page" do
    get root_url
    assert_response :success
    assert_select "link[rel='icon'][href='https://assets.hackclub.com/icon-rounded.png']"
    assert_select "h1", "Hack Club NDA"
    assert_select "a[href='/llms.txt']", "llms.txt"
  end

  test "links to the status check page" do
    get root_url
    assert_select "a[href='/check']", "Check an NDA"
  end

  test "renders the status check form without looking anything up on the server" do
    get check_url, params: { q: "U0123ABCDEF" }
    assert_response :success
    assert_select "h1", "Check an NDA"
    assert_select "form[data-status-check][action='/check'] input[name='q'][required]"
    assert_select "input[name='q'][value]", false
    assert_select "[data-status-check-result][hidden]"
  end
end
