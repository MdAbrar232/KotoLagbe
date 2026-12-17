import Icon from "../Icon.jsx";
import "./TransportDiscovery.css";

export default function TransportDiscovery({ onExplore }) {
  return (
    <section className="transport-discovery" aria-labelledby="transport-discovery-title">
      <div className="transport-discovery-copy">
        <h2 id="transport-discovery-title">Find your way around Dhaka</h2>
        <p>Compare fares between places and transport stops, or share a route you know.</p>
      </div>
      <button type="button" onClick={onExplore}>
        Plan a trip <Icon name="arrow" />
      </button>
    </section>
  );
}
