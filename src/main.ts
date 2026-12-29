import { App } from './app';
import './style.css';

function showError(error: unknown): void {
  console.error(error);
  const message = document.querySelector<HTMLElement>('#error')!;
  message.textContent = error instanceof Error ? error.message : String(error);
  message.hidden = false;
}

App.start(document.querySelector<HTMLCanvasElement>('#screen')!, showError).catch(showError);
