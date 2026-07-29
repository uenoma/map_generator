import { render, screen } from '@testing-library/react';
import App from './App';

test('renders map generator title', () => {
  render(<App />);
  const titleElement = screen.getByText(/街マップジェネレーター/i);
  expect(titleElement).toBeInTheDocument();
});
