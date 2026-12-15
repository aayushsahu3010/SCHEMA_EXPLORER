// @vitest-environment jsdom
import { it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Button } from "../../src/components/ui/button";
it("renders accessible actions", () => {
  expect(render(<Button>Import</Button>).getByRole("button").textContent).toBe(
    "Import",
  );
});
