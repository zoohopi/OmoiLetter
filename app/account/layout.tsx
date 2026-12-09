import type { ReactNode } from "react";
import styles from "./ManagerTheme.module.css";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <div className={styles.scope}>{children}</div>;
}
