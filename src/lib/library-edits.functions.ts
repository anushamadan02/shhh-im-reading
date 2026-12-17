import { createServerFn } from "@tanstack/react-start";

import {
  bookIdSchema,
  markReadSchema,
  newBookSchema,
  orderSchema,
  passcodeSchema,
} from "@/lib/library-edits";
import {
  checkPasscode,
  insertBook,
  markRead,
  putBack,
  readEdits,
  readOrder,
  saveOrder,
  takeOffShelf,
} from "@/lib/library-edits.server";

export const getLibraryEdits = createServerFn({ method: "GET" }).handler(async () => readEdits());

export const getLibraryOrder = createServerFn({ method: "GET" }).handler(async () => readOrder());

export const saveLibraryOrder = createServerFn({ method: "POST" })
  .inputValidator((data) => orderSchema.parse(data))
  // No passcode: anyone may rearrange books within a rack.
  .handler(async ({ data }) => saveOrder(data.section, data.bookIds));

export const unlockLibrary = createServerFn({ method: "POST" })
  .inputValidator((data) => passcodeSchema.parse(data))
  .handler(async ({ data }) => checkPasscode(data.passcode));

export const addBook = createServerFn({ method: "POST" })
  .inputValidator((data) => newBookSchema.parse(data))
  .handler(async ({ data }) => {
    const allowed = await checkPasscode(data.passcode);
    if (!allowed.ok) return allowed;
    return insertBook(data);
  });

export const removeBook = createServerFn({ method: "POST" })
  .inputValidator((data) => bookIdSchema.parse(data))
  .handler(async ({ data }) => {
    const allowed = await checkPasscode(data.passcode);
    if (!allowed.ok) return allowed;
    return takeOffShelf(data.bookId);
  });

export const markBookRead = createServerFn({ method: "POST" })
  .inputValidator((data) => markReadSchema.parse(data))
  .handler(async ({ data }) => {
    const allowed = await checkPasscode(data.passcode);
    if (!allowed.ok) return allowed;
    return markRead(data.bookId, data.readYear);
  });

export const restoreBook = createServerFn({ method: "POST" })
  .inputValidator((data) => bookIdSchema.parse(data))
  .handler(async ({ data }) => {
    const allowed = await checkPasscode(data.passcode);
    if (!allowed.ok) return allowed;
    return putBack(data.bookId);
  });
