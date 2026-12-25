import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// Unexpected legacy response/renderer failures must not leave a blank page.
class WorkspaceBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error("Planner render failed", error?.name); }
  render() {
    if (!this.state.failed) return this.props.children;
    let zh = true;
    try { zh = localStorage.getItem("ntunhs_language") !== "en"; } catch {}
    return <main role="alert" style={{maxWidth:560,margin:"80px auto",padding:24,fontFamily:"system-ui"}}>
      <h1>{zh ? "畫面載入異常" : "Workspace could not be displayed"}</h1>
      <p>{zh ? "請重新載入。此步驟不會刪除已儲存的課表；若剛才有送出操作，請先確認結果再重複操作。" : "Reload to recover. Saved plans are not deleted. If you submitted a change, verify its result before repeating it."}</p>
      <button onClick={()=>window.location.reload()}>{zh ? "重新載入" : "Reload"}</button>
    </main>;
  }
}
createRoot(document.getElementById('root')).render(
  <StrictMode><WorkspaceBoundary><App /></WorkspaceBoundary></StrictMode>
);
