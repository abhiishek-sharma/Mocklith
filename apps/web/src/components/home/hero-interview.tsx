import { QuillMascot } from "@/components/QuillMascot";
import styles from "@/app/home.module.css";

const answer = "if (requestId === latestRequest) {\n  showResults(results);\n}";

export function HeroInterview() {
  return (
    <figure aria-label="Frontend mock interview preview" className={styles.interviewScene}>
      <QuillMascot scene="hero" mood="greeting" message="Got a job description? I’ll turn it into your next interview. 🚀" priority className={styles.mascot} />
      <div className={styles.interviewCard}>
        <div className={styles.interviewHeading}>
          <strong>Quill</strong>
          <span>Frontend mock interview</span>
        </div>
        <div className={styles.interviewContent}>
          <p>How would you handle search requests that finish out of order?</p>
          <pre aria-label="Example answer"><code>{answer.split("\n").map((line, index) => (
            <span key={line}><span aria-hidden>{index + 1}</span>{line}</span>
          ))}</code></pre>
          <div className={styles.followUp}>
            <span>Follow-up</span>
            <p>What if the user clears the search?</p>
          </div>
        </div>
      </div>
    </figure>
  );
}
