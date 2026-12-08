class ApiRequestDay < ApplicationRecord
  def self.add(counts)
    rows = counts.map { |day, count| { day: day, count: count } }
    upsert_all(rows, unique_by: :day, on_duplicate: Arel.sql("count = api_request_days.count + EXCLUDED.count"))
  end

  def self.total_since(days_ago) = where(day: (Date.current - (days_ago - 1))..).sum(:count)
end
