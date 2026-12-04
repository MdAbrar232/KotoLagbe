import "./TransportDiscovery.css";

export default function TransportDiscovery({ onExplore }) {
  return (
    <section className="transport-discovery" aria-labelledby="transport-discovery-title">
      <div>
        <h2 id="transport-discovery-title">Getting around Dhaka</h2>
        <p>Choose places or transport stops, compare fares, and share a route.</p>
      </div>
      <button type="button" onClick={onExplore}>
        Explore transport fares <span aria-hidden="true">→</span>
      </button>
    </section>
  );
}
