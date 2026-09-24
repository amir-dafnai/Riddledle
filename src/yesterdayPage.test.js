import { render, screen, waitFor } from "@testing-library/react";

// jest can't resolve react-router-dom v7 under CRA's config (App.test.js fails
// on it too), and YesterdayPage only needs useNavigate.
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn() }), {
  virtual: true,
});

import YesterdayPage from "./YesterdayPage";

// A riddle group exactly as the server sends it: the solution is display-order
// (English unreversed, Hebrew reversed) and carries its language. Note "Enter"
// is mixed case here, the way it is authored in the jsonl.
const serverResponse = (riddle) => ({
  riddle_group: {
    id: String(riddle.id),
    group: [riddle],
    winner: { user_name: "Amir", email: "a@b.com", time: "42.00", date: "23/09" },
  },
});

const mockFetch = (riddle) => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(serverResponse(riddle)) })
  );
};

const squareText = (container) =>
  [...container.querySelectorAll(".square")].map((el) => el.textContent);

afterEach(() => {
  jest.resetAllMocks();
});

test("yesterday's page renders an english riddle left-to-right and uppercase", async () => {
  mockFetch({
    id: 769,
    definition: "What key?! Come inside!",
    solution: [..."Enter"],
    credit: null,
    credit_email: null,
    language: "en",
  });

  const { container } = render(<YesterdayPage />);
  await waitFor(() => expect(screen.queryByText("Loading...")).toBeNull());

  const heading = screen.getByRole("heading", { level: 1, name: /What key/ });
  expect(heading).toHaveAttribute("dir", "ltr");
  // Uppercased by normalizeRiddleGroup, and in reading order.
  expect(squareText(container).slice(0, 5)).toEqual(["E", "N", "T", "E", "R"]);
});

test("yesterday's page still renders a hebrew riddle right-to-left", async () => {
  mockFetch({
    id: 1,
    definition: "בירת צרפת",
    solution: [..."פריז"].reverse(), // display order, as the server sends it
    credit: null,
    credit_email: null,
    language: "he",
  });

  const { container } = render(<YesterdayPage />);
  await waitFor(() => expect(screen.queryByText("Loading...")).toBeNull());

  const heading = screen.getByRole("heading", { level: 1, name: /בירת צרפת/ });
  expect(heading).toHaveAttribute("dir", "rtl");
  expect(squareText(container).slice(0, 4)).toEqual(["ז", "י", "ר", "פ"]);
});
