import type { ReactNode } from "react";
import styles from "../account/ManagerTheme.module.css";

export default function PaymentLayout({ children }: { children: ReactNode }) {
  return <div className={styles.scope}>{children}</div>;
}
