// The owner's passcode, remembered until the page is closed so it is typed once per visit.
let remembered = "";

export function rememberedPasscode(): string {
  return remembered;
}

export function rememberPasscode(passcode: string): void {
  remembered = passcode;
}
