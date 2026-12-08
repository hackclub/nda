class ApiRequestCounter
  mattr_accessor :flush_interval, default: 15.seconds

  @lock = Mutex.new
  @pending = Hash.new(0)

  class << self
    def increment(day = Date.current)
      @lock.synchronize do
        start_flusher unless @pid == Process.pid
        @pending[day] += 1
      end
    end

    def flush
      batch = @lock.synchronize { @pending.tap { @pending = Hash.new(0) } }
      return if batch.empty?

      Rails.application.executor.wrap { ApiRequestDay.add(batch) }
    rescue => error
      @lock.synchronize { batch.each { |day, count| @pending[day] += count } }
      Rails.error.report(error, handled: true)
    end

    private

    def start_flusher
      # a forked child inherits the parent's unflushed counts, which the parent will flush itself
      @pending = Hash.new(0)
      @pid = Process.pid
      return unless flush_interval

      Thread.new do
        loop do
          sleep flush_interval
          flush
        end
      end
      at_exit { flush }
    end
  end
end
