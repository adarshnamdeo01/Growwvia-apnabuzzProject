export default function Logo({ size = 'md', className = '' }) {
  return (
    <span className={`logo logo-${size} ${className}`}>
      <img src="/logo.png" alt="ApnaBuzz - Har Thali Mein Buzz" />
    </span>
  );
}
