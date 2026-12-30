const fs = require("fs");
const path = require("path");

const matter = require("gray-matter");

const root = path.join(__dirname, "..", "..");
const projectsDir = path.join(root, "src", "projects");

const GRID_CLASSES = ["grid-col1", "grid-col2", "grid-col3"];

function parseBoolean(value) {
  return value === true || value === "true";
}

function isVisibleOnSite(data) {
  if (!data || typeof data !== "object") {
    return true;
  }

  if (data.visibleOnSite !== undefined && data.visibleOnSite !== null) {
    return parseBoolean(data.visibleOnSite);
  }

  if (data.draft !== undefined && data.draft !== null) {
    return !parseBoolean(data.draft);
  }

  return true;
}

function isHiddenFromSite(data) {
  return !isVisibleOnSite(data);
}

function loadCmsProjects() {
  if (!fs.existsSync(projectsDir)) {
    return [];
  }

  return fs
    .readdirSync(projectsDir)
    .filter(function (file) {
      return file.endsWith(".md");
    })
    .map(function (file) {
      const content = fs.readFileSync(path.join(projectsDir, file), "utf8");
      const parsed = matter(content);
      const slug = parsed.data.slug || file.replace(/\.md$/, "");

      return {
        slug: slug,
        data: parsed.data,
      };
    });
}

// A protected project's images folder isn't published, so its card uses a public copy
// of the thumbnail, made by scripts/sync-project-config.js.
function publicCardThumb(slug, data) {
  const thumb = data.cardThumb || "";

  if (!data.passwordProtected || !thumb.startsWith("/projects/" + slug + "/images/")) {
    return thumb;
  }

  return "/assets/card-thumbs/" + slug + path.extname(thumb);
}

function slugifyCategory(label) {
  return label.trim().toLowerCase().replace(/\s+/g, "-");
}

function projectCategories(cardTag) {
  return (cardTag || "Product Design")
    .split("•")
    .map(function (tag) {
      return slugifyCategory(tag);
    })
    .filter(Boolean);
}

function buildWorkCategories(cmsProjects) {
  const labels = new Set();

  cmsProjects.forEach(function (project) {
    if (isHiddenFromSite(project.data)) {
      return;
    }

    (project.data.cardTag || "Product Design")
      .split("•")
      .forEach(function (tag) {
        const label = tag.trim();
        if (label) {
          labels.add(label);
        }
      });
  });

  return Array.from(labels)
    .sort()
    .map(function (label) {
      return {
        label: label,
        slug: slugifyCategory(label),
      };
    });
}

function buildWorkColumns(cmsProjects) {
  const work = cmsProjects
    .filter(function (project) {
      return isVisibleOnSite(project.data);
    })
    .map(function (project) {
      const data = project.data;

      return {
        slug: project.slug,
        title: data.title,
        href: "/projects/" + project.slug + "/index.html",
        cardDescription: data.cardDescription || "",
        cardTag: data.cardTag || "Product Design",
        cardThumb: publicCardThumb(project.slug, data),
        workOrder: data.workOrder ?? 99,
        categories: projectCategories(data.cardTag),
      };
    })
    .sort(function (a, b) {
      return a.workOrder - b.workOrder;
    });

  const columns = GRID_CLASSES.map(function (gridClass) {
    return { gridClass: gridClass, projects: [] };
  });

  work.forEach(function (project, index) {
    columns[index % columns.length].projects.push(project);
  });

  return columns.filter(function (column) {
    return column.projects.length > 0;
  });
}

function buildFeaturedProjects(cmsProjects, featuredBasePath) {
  const featured = [];

  if (fs.existsSync(featuredBasePath)) {
    const base = JSON.parse(fs.readFileSync(featuredBasePath, "utf8"));
    base.forEach(function (project) {
      const hasCmsEntry = cmsProjects.some(function (entry) {
        return entry.slug === project.slug;
      });

      if (!hasCmsEntry) {
        featured.push(project);
      }
    });
  }

  cmsProjects.forEach(function (project) {
    const data = project.data;

    if (!data.featured || isHiddenFromSite(data)) {
      return;
    }

    if (featured.some(function (entry) { return entry.slug === project.slug; })) {
      return;
    }

    featured.push({
      slug: project.slug,
      title: data.title,
      href: "/projects/" + project.slug + "/",
      cardDescription: data.cardDescription || "",
      cardTag: data.cardTag || "Product Design",
      cardThumb: publicCardThumb(project.slug, data),
      featuredOrder: data.featuredOrder || 99,
    });
  });

  featured.sort(function (a, b) {
    return (a.featuredOrder || 99) - (b.featuredOrder || 99);
  });

  featured.forEach(function (project, index) {
    project.gridClass = GRID_CLASSES[index % GRID_CLASSES.length];
  });

  return featured;
}

module.exports = {
  GRID_CLASSES: GRID_CLASSES,
  isVisibleOnSite: isVisibleOnSite,
  isHiddenFromSite: isHiddenFromSite,
  loadCmsProjects: loadCmsProjects,
  publicCardThumb: publicCardThumb,
  buildWorkColumns: buildWorkColumns,
  buildWorkCategories: buildWorkCategories,
  buildFeaturedProjects: buildFeaturedProjects,
};
