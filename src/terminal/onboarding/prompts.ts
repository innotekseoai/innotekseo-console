import Enquirer from "enquirer";
import chalk from "chalk";

const enquirer = new Enquirer();

export async function ask(message: string, defaultValue?: string): Promise<string> {
  const response = await enquirer.prompt({
    type: "input",
    name: "value",
    message,
    initial: defaultValue,
  }) as { value: string };
  return response.value.trim();
}

export async function askSecret(message: string): Promise<string> {
  const response = await enquirer.prompt({
    type: "password",
    name: "value",
    message,
  }) as { value: string };
  return response.value.trim();
}

export async function askChoice(
  message: string,
  choices: Array<{ name: string; hint?: string }>,
  defaultIndex: number = 0,
): Promise<string> {
  const response = await enquirer.prompt({
    type: "select",
    name: "value",
    message,
    choices: choices.map((c) => ({ name: c.name, message: c.name, hint: c.hint })),
    initial: defaultIndex,
  }) as { value: string };
  return response.value;
}

export async function askConfirm(message: string, defaultYes: boolean = true): Promise<boolean> {
  const response = await enquirer.prompt({
    type: "confirm",
    name: "value",
    message,
    initial: defaultYes,
  }) as { value: boolean };
  return response.value;
}

export function printBanner(version: string): void {
  console.log("");
  console.log(chalk.cyan("  InnotekSEO Terminal") + chalk.gray(` v${version}`));
  console.log(chalk.gray("  AI-powered SEO from your command line"));
  console.log("");
}

export function printSuccess(message: string): void {
  console.log(chalk.green("  ✓ ") + message);
}

export function printError(message: string): void {
  console.log(chalk.red("  ✗ ") + message);
}

export function printInfo(message: string): void {
  console.log(chalk.gray("  ") + message);
}

export function printDivider(): void {
  console.log(chalk.gray("  " + "─".repeat(48)));
}
