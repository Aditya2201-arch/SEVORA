import { SevoraMark } from "./SevoraMark";

interface SevoraLoaderProps {
  fullScreen?: boolean;
  size?: number;
  label?: string;
}

export function SevoraLoader({
  fullScreen = false,
  size = fullScreen ? 96 : 28,
  label = "Ghar ka khaana aa raha hai...",
}: SevoraLoaderProps) {
  if (!fullScreen) {
    return (
      <span aria-busy="true" className="sevora-loader-inline" role="status">
        <span className="visually-hidden">Loading</span>
        <SevoraMark size={size} spinning />
      </span>
    );
  }

  return (
    <div aria-busy="true" className="sevora-loader-fullscreen" role="status">
      <span className="visually-hidden">Loading</span>
      <SevoraMark size={size} spinning />
      <strong className="sevora-loader-wordmark">SEVORA</strong>
      <span className="sevora-loader-label">{label}</span>
    </div>
  );
}
