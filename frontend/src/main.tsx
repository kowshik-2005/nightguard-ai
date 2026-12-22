import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/geist-mono/index.css";
import "./styles.css";
import Landing from "./Landing";
const App = lazy(() => import("./App"));
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user">
      <Suspense
        fallback={
          <div role="status" className="skeleton">
            Opening workspace…
          </div>
        }
      >
        <Routes>
          <Route path="/app/*" element={<App />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
    </MotionConfig>
  </BrowserRouter>,
);
