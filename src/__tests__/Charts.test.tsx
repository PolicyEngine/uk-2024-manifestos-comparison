import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import DecileChart from "../components/DecileChart";
import HouseholdImpacts from "../components/HouseholdImpacts";
import MetricBarChart from "../components/MetricBarChart";
import { PARTIES } from "../types";

vi.hoisted(() => vi.stubEnv("NEXT_PUBLIC_API_URL", "https://example.test"));

// Mantine scrolls the highlighted option into view, which jsdom lacks.
HTMLElement.prototype.scrollIntoView = vi.fn();
afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  vi.unstubAllEnvs();
});

beforeEach(() => {
  // Give ResponsiveContainer a measurable initial size in jsdom.
  vi.spyOn(HTMLDivElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLDivElement) {
      return this.classList.contains("recharts-responsive-container")
        ? new DOMRect(0, 0, 900, 350)
        : new DOMRect();
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function expectBarChart(container: HTMLElement, parties: readonly string[]) {
  await waitFor(() => {
    const ticks = container.querySelectorAll(".recharts-xAxis-tick-labels text");
    expect(Array.from(ticks, (tick) => tick.textContent)).toEqual(parties);
  });
  expect(container.querySelector(".recharts-legend-wrapper")).toBeNull();
}

it("shows the three societal party labels without a Cost legend", async () => {
  const data = PARTIES.map((manifesto, i) => ({
    manifesto, cost: (i + 1) * 1e9, benefits: 0, taxes: 0,
    povertyImpact: 0, childPovertyImpact: 0, adultPovertyImpact: 0,
    seniorPovertyImpact: 0, giniIndexImpact: 0, year: 2028,
    includesIndirectImpacts: true,
  }));
  const { container } = render(
    <MetricBarChart data={data} metric={{ key: "cost", label: "Cost", unit: "bn" }} />,
  );
  await expectBarChart(container, PARTIES);
});

const householdParties = ["Conservatives", "Labour", "Liberal Democrats"];

async function renderHousehold() {
  const user = userEvent.setup();
  const results = householdParties.flatMap((party, i) => [
    { party, metric: "Net change", value: i + 1 },
    { party, metric: "Stamp Duty", value: i + 10 },
  ]);
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(results));
  const { container } = render(
    <MantineProvider env="test">
      <HouseholdImpacts year={2028} includeIndirect />
    </MantineProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Calculate impacts" }));
  return { container, user };
}

it("shows the three household party labels without a legend", async () => {
  const { container } = await renderHousehold();
  await expectBarChart(container, householdParties);
});

it("names Stamp Duty in the household tooltip after selection", async () => {
  const { container, user } = await renderHousehold();
  await user.click(await screen.findByLabelText("Select a metric", { selector: "input" }));
  await user.click(await screen.findByRole("option", { name: "Stamp Duty" }));
  const chart = screen.getByRole("application");
  fireEvent.focus(chart);
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  await waitFor(() => {
    expect(container.querySelector(".recharts-tooltip-item-name")).toHaveTextContent("Stamp Duty");
  });
});

it("keeps the three party names in the decile line legend", async () => {
  const data = PARTIES.map((reform, i) => ({
    reform, decile: 1, relativeIncomeChange: i + 1, year: 2028,
    includesIndirectImpacts: true,
  }));
  const { container } = render(<DecileChart data={data} />);
  await waitFor(() => {
    const legend = container.querySelector(".recharts-legend-wrapper");
    for (const party of PARTIES) expect(legend).toHaveTextContent(party);
  });
});
