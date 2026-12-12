const images: Record<string, string> = {
  Germany: "industry",
  Japan: "navy",
  Italy: "aviation",
  Spain: "public",
  UK: "trade",
  France: "diplomacy",
  USA: "transport",
  China: "industry",
  Poland: "transport",
  Czech: "trade",
  USSR: "public",
  Turkey: "diplomacy",
  Austria: "aviation",
  Iran: "navy",
};
export function portrait(country: string) {
  if (miniatures && Object.hasOwn(images, country))
    return {
      backgroundImage: "url(/cities/" + country + ".webp)",
      backgroundPosition: "center",
    };
  const position = Object.keys(images).indexOf(country) < 7 ? "30%" : "70%";
  return {
    backgroundImage: "url(/art/" + (images[country] ?? "trade") + ".webp)",
    backgroundPosition: "center " + position,
  };
}

export const miniatures = process.env.NEXT_PUBLIC_CLASSIC_ROOM !== "1";
