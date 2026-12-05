import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, taskFilePath, uploadTooBig } from "./task-files";

describe("task file uploads", () => {
  it("accepts files up to 2 GB and nothing larger", () => {
    expect(uploadTooBig(25 * 1024 * 1024)).toBe(false);
    expect(uploadTooBig(MAX_UPLOAD_BYTES)).toBe(false);
    expect(uploadTooBig(MAX_UPLOAD_BYTES + 1)).toBe(true);
  });
  it("keeps chat and evidence files inside the task's own folder", () => {
    expect(taskFilePath("task-1", "chat", "my photo (1).png", "abc")).toBe("task-1/chat/abc-my_photo__1_.png");
    expect(taskFilePath("task-1", "evidence", "../../x.pdf", "abc")).toBe("task-1/evidence/abc-.._.._x.pdf");
  });
});
