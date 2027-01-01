import { SevoraMark } from "./SevoraMark";

interface SevoraLogoProps {
  size?: number;
  showTagline?: boolean;
}

export function SevoraLogo({ size = 48, showTagline = false }: SevoraLogoProps) {
  return (
    <span className="sevora-logo">
      <SevoraMark size={size} />
      <span className="sevora-logo-copy">
        <span className="sevora-wordmark">SEVORA</span>
        {showTagline && <span className="sevora-logo-tagline">Ab ghar ki yaad nahi, ghar ka khaana.</span>}
      </span>
    </span>
  );
}
