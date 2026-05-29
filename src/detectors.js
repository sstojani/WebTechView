export const categories = {
  analytics: 'Analytics',
  blogs: 'Blogs',
  cdn: 'CDN',
  cms: 'CMS',
  databases: 'Databases',
  ecommerce: 'Ecommerce',
  feeds: 'Feeds',
  fonts: 'Font scripts',
  frameworks: 'JavaScript frameworks',
  libraries: 'JavaScript libraries',
  maps: 'Maps',
  miscellaneous: 'Miscellaneous',
  photoGalleries: 'Photo galleries',
  programming: 'Programming languages',
  security: 'Security',
  seo: 'SEO',
  tagManagers: 'Tag managers',
  ui: 'UI frameworks',
  videoPlayers: 'Video players',
  webServers: 'Web servers',
  widgets: 'Widgets',
  wordpressPlugins: 'WordPress plugins'
};

export const detectors = [
  {
    name: 'nginx',
    category: categories.webServers,
    headers: {
      server: [{ pattern: /\bnginx(?:\/([\d.]+))?/i, version: 1 }]
    }
  },
  {
    name: 'Apache',
    category: categories.webServers,
    headers: {
      server: [{ pattern: /\bApache(?:\/([\d.]+))?/i, version: 1 }]
    }
  },
  {
    name: 'LiteSpeed',
    category: categories.webServers,
    headers: {
      server: [{ pattern: /\bLiteSpeed\b/i }],
      'x-litespeed-cache': [{ pattern: /.+/ }]
    }
  },
  {
    name: 'HTTP/3',
    category: categories.miscellaneous,
    headers: {
      'alt-svc': [{ pattern: /\bh3(?::|=|")/i }]
    }
  },
  {
    name: 'Cloudflare',
    category: categories.cdn,
    headers: {
      server: [{ pattern: /\bcloudflare\b/i }],
      'cf-ray': [{ pattern: /.+/ }]
    },
    html: [/\bcdnjs\.cloudflare\.com\b/i]
  },
  {
    name: 'Vercel',
    category: categories.cdn,
    headers: {
      server: [{ pattern: /\bVercel\b/i }],
      'x-vercel-id': [{ pattern: /.+/ }],
      'x-vercel-cache': [{ pattern: /.+/ }]
    }
  },
  {
    name: 'Netlify',
    category: categories.cdn,
    headers: {
      server: [{ pattern: /\bNetlify\b/i }],
      'x-nf-request-id': [{ pattern: /.+/ }]
    }
  },
  {
    name: 'PHP',
    category: categories.programming,
    headers: {
      'x-powered-by': [{ pattern: /\bPHP\/([\d.]+)/i, version: 1 }]
    },
    cookies: [{ pattern: /\bPHPSESSID=/i }]
  },
  {
    name: 'Express',
    category: categories.frameworks,
    headers: {
      'x-powered-by': [{ pattern: /\bExpress\b/i }]
    }
  },
  {
    name: 'ASP.NET',
    category: categories.programming,
    headers: {
      'x-powered-by': [{ pattern: /\bASP\.NET\b/i }],
      'x-aspnet-version': [{ pattern: /([\d.]+)/, version: 1 }]
    },
    html: [/\b__VIEWSTATE\b/i]
  },
  {
    name: 'WordPress',
    category: categories.cms,
    html: [
      /<meta[^>]+name=["']generator["'][^>]+content=["']WordPress\s*([\d.]+)?/i,
      /\/wp-content\//i,
      /\/wp-includes\//i
    ],
    versionPatterns: [
      /<meta[^>]+name=["']generator["'][^>]+content=["']WordPress\s*([\d.]+)/i,
      /[?&]ver=([\d.]+)[^"']*\/wp-(?:content|includes)\//i
    ]
  },
  {
    name: 'WordPress',
    category: categories.blogs,
    html: [/\/wp-content\//i, /\/wp-includes\//i]
  },
  {
    name: 'Slider Revolution',
    category: categories.widgets,
    html: [/\/(?:revslider|slider-revolution)\//i, /\brevslider\b/i, /\bslider[-_ ]revolution\b/i],
    versionPatterns: [
      /(?:revslider|slider-revolution)[^"']*[?&]ver=([\d.]+)/i,
      /revslider[^"']*\/([\d.]+)\//i
    ]
  },
  {
    name: 'Slider Revolution',
    category: categories.photoGalleries,
    html: [/\/(?:revslider|slider-revolution)\//i, /\brevslider\b/i, /\bslider[-_ ]revolution\b/i],
    versionPatterns: [
      /(?:revslider|slider-revolution)[^"']*[?&]ver=([\d.]+)/i,
      /revslider[^"']*\/([\d.]+)\//i
    ]
  },
  {
    name: 'Yoast SEO',
    category: categories.seo,
    html: [/yoast seo/i, /\/wp-content\/plugins\/wordpress-seo\//i, /class=["'][^"']*yoast/i]
  },
  {
    name: 'Yoast SEO',
    category: categories.wordpressPlugins,
    html: [/yoast seo/i, /\/wp-content\/plugins\/wordpress-seo\//i, /class=["'][^"']*yoast/i]
  },
  {
    name: 'Polylang',
    category: categories.wordpressPlugins,
    html: [/\/wp-content\/plugins\/polylang\//i, /\bpll_language\b/i, /\bpolylang\b/i]
  },
  {
    name: 'Shopify',
    category: categories.ecommerce,
    headers: {
      'x-shopid': [{ pattern: /.+/ }],
      'x-shopify-stage': [{ pattern: /.+/ }]
    },
    html: [/cdn\.shopify\.com/i, /Shopify\.theme/i]
  },
  {
    name: 'WooCommerce',
    category: categories.ecommerce,
    html: [/woocommerce/i, /wc-cart-fragments/i]
  },
  {
    name: 'Drupal',
    category: categories.cms,
    headers: {
      'x-generator': [{ pattern: /\bDrupal\s*([\d.]+)?/i, version: 1 }]
    },
    html: [/\/sites\/default\/files\//i, /content=["']Drupal\s*([\d.]+)?/i],
    versionPatterns: [/content=["']Drupal\s*([\d.]+)/i]
  },
  {
    name: 'Joomla',
    category: categories.cms,
    html: [/content=["']Joomla!\s*([\d.]+)?/i, /\/media\/system\/js\//i],
    versionPatterns: [/content=["']Joomla!\s*([\d.]+)/i]
  },
  {
    name: 'React',
    category: categories.frameworks,
    html: [/data-reactroot/i, /__REACT_DEVTOOLS_GLOBAL_HOOK__/i, /react(?:\.production\.min)?\.js/i],
    versionPatterns: [/react@([\d.]+)/i, /react(?:\.production\.min)?\.js\?ver=([\d.]+)/i]
  },
  {
    name: 'Next.js',
    category: categories.frameworks,
    headers: {
      'x-powered-by': [{ pattern: /\bNext\.js\b/i }],
      'x-nextjs-cache': [{ pattern: /.+/ }]
    },
    html: [/\/_next\/static\//i, /"__NEXT_DATA__"/i]
  },
  {
    name: 'Vue.js',
    category: categories.frameworks,
    html: [/data-v-[a-f0-9]+/i, /vue(?:\.runtime)?(?:\.global|\.esm-browser)?(?:\.prod)?\.js/i],
    versionPatterns: [/vue@([\d.]+)/i, /vue(?:\.runtime)?(?:\.global|\.esm-browser)?(?:\.prod)?\.js\?ver=([\d.]+)/i]
  },
  {
    name: 'Angular',
    category: categories.frameworks,
    html: [/\bng-version=["']([\d.]+)["']/i, /\bng-app\b/i],
    versionPatterns: [/\bng-version=["']([\d.]+)["']/i]
  },
  {
    name: 'jQuery',
    category: categories.libraries,
    html: [/jquery(?:-|\.)?([\d.]+)?(?:\.min)?\.js/i],
    versionPatterns: [
      /jquery(?:-|\.)?([\d.]+)(?:\.min)?\.js/i,
      /jquery(?:[^"']*)\.js\?ver=([\d.]+)/i,
      /jquery@([\d.]+)/i
    ]
  },
  {
    name: 'jQuery UI',
    category: categories.libraries,
    html: [/jquery-ui(?:\.min)?\.js/i, /jquery\.ui/i],
    versionPatterns: [/jquery-ui(?:[^"']*)\.js\?ver=([\d.]+)/i, /jquery-ui@([\d.]+)/i]
  },
  {
    name: 'jQuery Migrate',
    category: categories.libraries,
    html: [/jquery-migrate(?:\.min)?\.js/i],
    versionPatterns: [
      /jquery-migrate(?:-|\.)?([\d.]+)(?:\.min)?\.js/i,
      /jquery-migrate(?:[^"']*)\.js\?ver=([\d.]+)/i
    ]
  },
  {
    name: 'Modernizr',
    category: categories.libraries,
    html: [/modernizr(?:-[\d.]+)?(?:\.min)?\.js/i, /\bModernizr\b/],
    versionPatterns: [/modernizr-([\d.]+)(?:\.min)?\.js/i, /modernizr(?:[^"']*)\.js\?ver=([\d.]+)/i]
  },
  {
    name: 'Masonry',
    category: categories.libraries,
    html: [/masonry(?:\.pkgd)?(?:\.min)?\.js/i, /\bnew Masonry\b/i],
    versionPatterns: [/masonry(?:\.pkgd)?(?:[^"']*)\.js\?ver=([\d.]+)/i, /masonry@([\d.]+)/i]
  },
  {
    name: 'Isotope',
    category: categories.libraries,
    html: [/isotope(?:\.pkgd)?(?:\.min)?\.js/i, /\bnew Isotope\b/i],
    versionPatterns: [/isotope(?:\.pkgd)?(?:[^"']*)\.js\?ver=([\d.]+)/i, /isotope@([\d.]+)/i]
  },
  {
    name: 'Owl Carousel',
    category: categories.libraries,
    html: [/owl\.carousel(?:\.min)?\.(?:js|css)/i, /\bowl-carousel\b/i],
    versionPatterns: [/owl\.carousel(?:[^"']*)\.(?:js|css)\?ver=([\d.]+)/i, /owl\.carousel@([\d.]+)/i]
  },
  {
    name: 'prettyPhoto',
    category: categories.libraries,
    html: [/jquery\.prettyPhoto(?:\.min)?\.js/i, /\bprettyPhoto\b/i],
    versionPatterns: [/prettyPhoto(?:[^"']*)\.js\?ver=([\d.]+)/i]
  },
  {
    name: 'GSAP',
    category: categories.frameworks,
    html: [/gsap(?:\.min)?\.js/i, /TweenMax(?:\.min)?\.js/i, /\bgsap\./i],
    versionPatterns: [/gsap(?:[^"']*)\.js\?ver=([\d.]+)/i, /gsap@([\d.]+)/i]
  },
  {
    name: 'Bootstrap',
    category: categories.ui,
    html: [/bootstrap(?:\.bundle)?(?:\.min)?\.(?:css|js)/i],
    versionPatterns: [/bootstrap@([\d.]+)/i, /bootstrap(?:\.bundle)?(?:\.min)?\.(?:css|js)\?ver=([\d.]+)/i]
  },
  {
    name: 'Tailwind CSS',
    category: categories.ui,
    html: [/tailwind(?:\.min)?\.css/i, /\b(?:sm|md|lg|xl):[a-z0-9-:[\]\/]+/i]
  },
  {
    name: 'Google Analytics',
    category: categories.analytics,
    html: [/www\.googletagmanager\.com\/gtag\/js\?id=G-/i, /GoogleAnalyticsObject/i, /\bgtag\(/i]
  },
  {
    name: 'Google Tag Manager',
    category: categories.tagManagers,
    html: [/www\.googletagmanager\.com\/gtm\.js/i, /GTM-[A-Z0-9]+/i]
  },
  {
    name: 'Google Maps',
    category: categories.maps,
    html: [/maps\.googleapis\.com/i, /maps\.google\.com/i, /\bgoogle\.maps\b/i]
  },
  {
    name: 'YouTube',
    category: categories.videoPlayers,
    html: [/youtube\.com\/embed\//i, /youtu\.be\//i, /www\.youtube\.com\/iframe_api/i]
  },
  {
    name: 'Google Font API',
    category: categories.fonts,
    html: [/fonts\.googleapis\.com/i, /fonts\.gstatic\.com/i]
  },
  {
    name: 'Font Awesome',
    category: categories.fonts,
    html: [/font-?awesome/i, /\/fa-(?:solid|regular|brands)-[0-9]/i],
    versionPatterns: [/font-?awesome(?:[^"']*)\.(?:css|js)\?ver=([\d.]+)/i, /font-awesome\/([\d.]+)\//i]
  },
  {
    name: 'Twitter Emoji (Twemoji)',
    category: categories.fonts,
    html: [/twemoji/i, /s\.w\.org\/images\/core\/emoji/i],
    versionPatterns: [/emoji\/([\d.]+)\//i]
  },
  {
    name: 'RSS',
    category: categories.feeds,
    html: [/<link[^>]+type=["']application\/rss\+xml["']/i, /\/feed\/?/i]
  },
  {
    name: 'Open Graph',
    category: categories.miscellaneous,
    html: [/<meta[^>]+property=["']og:/i]
  },
  {
    name: 'WhatsApp Business Chat',
    category: 'Live chat',
    html: [/wa\.me\//i, /api\.whatsapp\.com\/send/i, /whatsapp[^"']*(?:chat|widget|button)/i]
  },
  {
    name: 'Matomo',
    category: categories.analytics,
    html: [/\b_paq\b/i, /matomo\.js/i, /piwik\.js/i]
  },
  {
    name: 'Hotjar',
    category: categories.analytics,
    html: [/static\.hotjar\.com/i, /\bhj\(/i]
  },
  {
    name: 'reCAPTCHA',
    category: categories.security,
    html: [/www\.google\.com\/recaptcha/i, /grecaptcha/i]
  }
];
