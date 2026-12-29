import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import { CloseAlertWindow } from "./components/CloseAlertWindow";

const isCloseAlert = window.location.hash === "#close-alert";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isCloseAlert ? <CloseAlertWindow /> : <App />}
  </React.StrictMode>
);
