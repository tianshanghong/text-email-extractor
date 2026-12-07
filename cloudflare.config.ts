export default {
  worker: {
    name: "textemailextractor",
    compatibilityDate: "2026-12-02",
    workersDev: false,
    previewUrls: false,
    // Replace with your own domain when self-hosting
    domains: ["textemailextractor.com"],
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
};
