class CreateApiRequestDays < ActiveRecord::Migration[8.1]
  def change
    create_table :api_request_days do |t|
      t.date :day, null: false, index: { unique: true }
      t.bigint :count, null: false, default: 0
    end
  end
end
