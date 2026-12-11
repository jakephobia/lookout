export interface DesignTokenReader {
  getPropertyValue(property: string): string;
}

export function getRequiredDesignToken(
  styles: DesignTokenReader,
  name: string,
): string {
  const value = styles.getPropertyValue(name).trim();

  if (!value) {
    throw new Error(`Missing design token: ${name}`);
  }

  return value;
}
