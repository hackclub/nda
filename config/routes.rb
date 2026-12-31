Rails.application.routes.draw do
  root "home#index"
  get "/check", to: "home#check", as: :check

  get "/auth/hack_club", to: "sessions#new", as: :login
  get "/auth/hack_club/callback", to: "sessions#callback", as: :oauth_callback
  delete "/logout", to: "sessions#destroy", as: :logout

  resource :nda_signature, only: %i[show create] do
    post :resend_cosigner_invite
    post :change_cosigner_email
    delete :retry
  end
  resource :legacy_nda_import, only: %i[show create] do
    post :challenge
    post :resend_challenge
    post :lookup
    post :lookup_email
    post :change_email
  end

  get "/cosign/:token", to: "cosignatures#show", as: :cosign
  post "/cosign/:token", to: "cosignatures#create"

  namespace :admin do
    root "dashboard#index"
    post "retry_failed_airtable_jobs", to: "dashboard#retry_failed_airtable_jobs"
    resources :nda_signatures, only: %i[update destroy] do
      post :sync, on: :member
      post :change_cosigner_email, on: :member
    end
    resources :users, only: [] do
      post :recheck_airtable, on: :member
      post :reset_nda, on: :member
      post :require_current_nda, on: :member
      post :link_nda, on: :member
      post :unlink_nda, on: :member
    end
    resources :legacy_nda_imports, only: %i[index update]
  end

  get "/openapi.json", to: "api/v1/docs#openapi", as: :openapi

  namespace :api do
    namespace :v1 do
      get "docs", to: "docs#index", as: :docs
      get "nda_status/:slack_id", to: "nda_statuses#show", as: :nda_status,
        constraints: { slack_id: /[^\/]+/ }, format: false
      get "badges/:name", to: "badges#show", as: :badge, constraints: { name: /ndas|requests/ }, format: false
    end
  end

  get "up" => "rails/health#show", as: :rails_health_check
end
