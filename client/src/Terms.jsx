// The terms a customer accepts before booking. Add the rest of the real list here.
const TERMS = ['Once booked, tickets cannot be cancelled, modified, or refunded.'];

export default function Terms() {
  return (
    <div className="terms">
      <h3>Terms and conditions</h3>
      <ul>
        {TERMS.map((term) => (
          <li key={term}>{term}</li>
        ))}
      </ul>
    </div>
  );
}
