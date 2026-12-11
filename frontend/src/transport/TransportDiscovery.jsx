import Icon from "../Icon.jsx";
import "./TransportDiscovery.css";

export default function TransportDiscovery({ onExplore }) {
  return (
    <section className="transport-discovery" aria-labelledby="transport-discovery-title">
      <div className="route-emblem"><Icon name="route" /></div>
      <div className="transport-discovery-copy">
        <h2 id="transport-discovery-title">Getting around Dhaka</h2>
        <p>Compare fares between places and transport stops, or share a route you know.</p>
      </div>
      <button type="button" onClick={onExplore}>
        Explore transport fares <Icon name="arrow" />
      </button>
    </section>
  );
}
