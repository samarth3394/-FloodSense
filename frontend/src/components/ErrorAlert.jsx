export function ErrorAlert({ title = "Unable to load data", message, onRetry }) {
  return (
    <div className="rounded-2xl border border-rose-400/35 bg-rose-950/40 p-4 text-sm text-rose-100 backdrop-blur-md">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-rose-200">{title}</p>
          {message && <p className="mt-1 text-rose-200/80">{message}</p>}
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="self-start rounded-xl border border-rose-300/35 bg-rose-500/20 px-3.5 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30 transition"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
