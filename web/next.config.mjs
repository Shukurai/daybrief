/** Static export: the site is plain files, the data is JSON written by the collector. */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  // The default corner would cover the language switch at the bottom of the rail.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
