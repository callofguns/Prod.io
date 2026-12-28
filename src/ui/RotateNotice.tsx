/** Phones play in landscape. Shown by CSS only while a phone is upright. */
export function RotateNotice() {
  return (
    <div class="rotate-notice" role="alert">
      <div class="rotate-card chassis screws">
        <svg class="rotate-icon" viewBox="0 0 20 16" shape-rendering="crispEdges" aria-hidden="true">
          <path class="rotate-phone" d="M1 1h7v1h-7zM1 2h1v11h-1zM7 2h1v11h-1zM1 13h7v1h-7zM4 11h1v1h-1z" />
          <path class="rotate-phone landscape" d="M9 8h10v1h-10zM9 9h1v5h-1zM18 9h1v5h-1zM9 14h10v1h-10zM16 11h1v1h-1z" />
          <path class="rotate-arrow" d="M10 1h4v1h-4zM14 2h1v2h-1zM12 4h5v1h-5zM13 5h3v1h-3zM14 6h1v1h-1z" />
        </svg>
        <p class="rotate-text">Turn your phone sideways to keep playing.</p>
      </div>
    </div>
  );
}
