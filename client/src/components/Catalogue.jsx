export default function Catalogue({ experiments, onSelect }) {
  return (
    <div className="catalogue-grid">
      {experiments.map((exp) => (
        <div className="card" key={exp.id}>
          <span className="subject">{exp.subject}</span>
          <h3>{exp.title}</h3>
          <p>{exp.description}</p>
          <button onClick={() => onSelect(exp.id)}>Open Experiment</button>
        </div>
      ))}
    </div>
  );
}
