import { describe, expect, it } from "vitest";
import { groupByStatus, STATUSES, type Task } from "@/lib/board";

const task = (id: string, status: string, position: number) => ({ id, status, position }) as Task;

describe("groupByStatus", () => {
  it("puts tasks in their column, ordered by position, with every column present", () => {
    const groups = groupByStatus([task("b", "todo", 2), task("a", "todo", 1), task("c", "done", 3)]);

    expect(Object.keys(groups)).toEqual(STATUSES.map((s) => s.id));
    expect(groups["todo"]?.map((t) => t.id)).toEqual(["a", "b"]);
    expect(groups["done"]?.map((t) => t.id)).toEqual(["c"]);
    expect(groups["review"]).toEqual([]);
  });
});
