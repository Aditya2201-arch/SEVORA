interface SevoraMarkProps {
  size?: number;
  spinning?: boolean;
  className?: string;
}

const bowlColors = ["#E9A23B", "#B8603E", "#E9A23B", "#B8603E", "#E9A23B"];

export function SevoraMark({ size = 48, spinning = false, className }: SevoraMarkProps) {
  const classes = [className, spinning ? "sevora-spin" : ""].filter(Boolean).join(" ");

  return (
    <svg
      aria-hidden="true"
      className={classes || undefined}
      focusable="false"
      height={size}
      viewBox="0 0 100 100"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="50" cy="50" fill="#1F4D3A" r="50" />
      <circle cx="50" cy="50" fill="none" r="43" stroke="#F7F1E3" strokeWidth="2" />
      {bowlColors.map((color, index) => {
        const angle = (-90 + index * 72) * (Math.PI / 180);
        const cx = 50 + Math.cos(angle) * 25;
        const cy = 50 + Math.sin(angle) * 25;

        return <circle key={index} cx={cx} cy={cy} fill={color} r="10.5" />;
      })}
      <circle cx="50" cy="50" fill="#F7F1E3" r="13" />
    </svg>
  );
}
