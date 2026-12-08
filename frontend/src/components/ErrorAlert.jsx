export function ErrorAlert({ title = "Unable to load data", message, onRetry }) {
  return (
    <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-red-300">{title}</p>
          {message && <p className="mt-1 text-red-200/80">{message}</p>}
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="self-start rounded-lg border border-red-400/30 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/30 transition"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
