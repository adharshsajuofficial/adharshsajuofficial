export const THEMES = {
  light: {
    name: "light",
    card: "#FBF3EC",
    border: "#EAD3CC",
    text: "#1E0B0C",
    secondary: "#7A5E5A",
    squares: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
    accent: "#E1141A",
    // 7-shade face ramp for light mode: lightest (skin highlights) -> darkest (hair/eyes)
    faceShades: [
      "#F7C6BF",
      "#F4A69E",
      "#F08A80",
      "#E1141A",
      "#B80E13",
      "#85090D",
      "#4A0508",
    ],
    sweep: "rgba(255, 255, 255, 0.55)",
    badgeBg: "#F1E2DD",
  },
  dark: {
    name: "dark",
    card: "#140A0B",
    border: "#2E1A1C",
    text: "#FBF3EC",
    secondary: "#A98F8B",
    squares: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"],
    accent: "#FF5A5E",
    // 7-shade face ramp for dark mode: flipped contrast (darkest hair -> brightest skin highlights)
    faceShades: [
      "#3D080B",
      "#5A0D12",
      "#821015",
      "#B51218",
      "#E1141A",
      "#FF5A5E",
      "#FF9E9F",
    ],
    sweep: "rgba(255, 240, 238, 0.35)",
    badgeBg: "#24100F",
  },
};
