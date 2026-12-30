const fs = require("fs");
const path = require("path");

const markdownIt = require("markdown-it");

const encryptProject = require("./scripts/lib/encrypt-project");

const md = markdownIt({
  html: true,
  breaks: true,
});

module.exports = function (eleventyConfig) {
  eleventyConfig.addFilter("renderMarkdown", function (content) {
    return md.render(content || "");
  });

  eleventyConfig.addFilter("projectImageSrc", function (src, slug) {
    if (!src) {
      return src;
    }

    if (src.startsWith("http") || src.startsWith("/")) {
      return src;
    }

    if (src.startsWith("images/")) {
      return src;
    }

    return "images/" + src.replace(/^images\//, "");
  });

  eleventyConfig.addFilter("encryptProject", function (html, slug, password) {
    const gates = JSON.parse(
      fs.readFileSync(path.join(__dirname, "data", "project-gates.json"), "utf8")
    );

    return encryptProject(
      String(html),
      slug,
      String(password || "").trim(),
      gates[slug] && gates[slug].salt
    );
  });

  eleventyConfig.addPassthroughCopy("projects/**/images");

  eleventyConfig.addPassthroughCopy("admin");
  eleventyConfig.addPassthroughCopy("CSS");
  eleventyConfig.addPassthroughCopy("scripts");
  eleventyConfig.addPassthroughCopy("assets");
  eleventyConfig.addPassthroughCopy("gallery.html");
  eleventyConfig.addPassthroughCopy("work.html");
  eleventyConfig.addPassthroughCopy("data");

  eleventyConfig.addWatchTarget("./src/projects/");
  eleventyConfig.addWatchTarget("./data/featured-projects.base.json");

  eleventyConfig.on("eleventy.after", function () {
    require("./scripts/publish-build-outputs.js")();
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
};
