export const API_URL =
  'https://script.google.com/macros/s/AKfycbwpvbyP-ulhiKLkaMGSuiRanSgVYpOr--7op_kfaM-B3vElJVftYEbqO3CuLt_VSMVYWQ/exec';

export const CACHE_KEY = 'portfolioData';

export const SOCIAL_LINKS = {
  linkedin: 'https://www.linkedin.com/in/azbayou/',
  github: 'https://github.com/azbayou',
};

export const PROFILE_FALLBACK = {
  profile: [
    {
      name: 'Bayu Aziz',
      headline: 'Data Engineer & Applied AI Engineer | 8+ Yrs Logistics Operations & Analytics',
      about:
        'Data & Applied AI Engineer bridging 8+ years of logistics operations expertise with modern data architectures and agentic AI.',
      email: 'bayuaziz.work@gmail.com',
      whatsapp: '6281222493838',
    },
  ],
  skills: [
    { category: 'Data Engineering', skill_name: 'Python' },
    { category: 'Data Engineering', skill_name: 'SQL' },
    { category: 'Data Engineering', skill_name: 'Apache Kafka' },
    { category: 'Data Engineering', skill_name: 'Apache Airflow' },
    { category: 'Data Engineering', skill_name: 'BigQuery' },
    { category: 'Data Engineering', skill_name: 'PostgreSQL' },
    { category: 'Applied AI & Automation', skill_name: 'RAG Systems' },
    { category: 'Applied AI & Automation', skill_name: 'Agentic AI Workflows' },
    { category: 'Applied AI & Automation', skill_name: 'LLM Integration' },
    { category: 'Applied AI & Automation', skill_name: 'n8n Automation' },
    { category: 'Analytics & Operations', skill_name: 'Looker Studio' },
    { category: 'Analytics & Operations', skill_name: 'Logistics Analytics' },
    { category: 'Analytics & Operations', skill_name: 'SLA & Recovery Modeling' },
    { category: 'Analytics & Operations', skill_name: 'Google Sheets Apps Script' },
    { category: 'Engineering Tools', skill_name: 'Docker' },
    { category: 'Engineering Tools', skill_name: 'Git & GitHub' },
    { category: 'Engineering Tools', skill_name: 'JavaScript' },
    { category: 'Engineering Tools', skill_name: 'Streamlit' },
  ],
  projects: [
    {
      id: 'p_ai',
      title: 'Ask My AI — Personal RAG Assistant',
      overview:
        'Interactive retrieval-augmented AI assistant grounded in my career documents, project notes, and logistics background for fast recruiter Q&A.',
      tools: 'Python, RAG, LLM, Streamlit',
      link_url: 'https://bay-ragcb.streamlit.app/',
      link_label: 'Launch App',
      image_url: '',
      is_featured: true,
    },
    {
      id: 'p_data',
      title: 'Real-Time Logistics Event Pipeline',
      overview:
        'End-to-end streaming and batch ingestion architecture built with Kafka, Airflow, and BigQuery to track operational delays and SLA recovery signals.',
      tools: 'Python, Kafka, Airflow, BigQuery, SQL',
      link_url: 'https://github.com/azbayou',
      link_label: 'View GitHub',
      image_url: '',
      is_featured: true,
    },
    {
      id: 'p_game',
      title: "Bayu's Profile Land — Interactive Village",
      overview:
        'Cozy 2D Phaser village portfolio where visitors explore Education, Experience, Projects, and Contact before ascending through the clouds to this profile.',
      tools: 'JavaScript, Phaser, Vite, Canvas',
      link_url: '/profile-land/',
      link_label: 'Play Village Game',
      image_url: '',
      is_featured: true,
    },
  ],
  experiences: [
    {
      id: 'e1',
      role_title: 'Data Engineer & Applied AI Builder',
      company: 'Independent / Applied Projects',
      period: '2024 – Present',
      description:
        'Designing streaming ETL pipelines, analytical data marts, and agentic AI workflows using Python, SQL, Kafka, Airflow, BigQuery, and RAG architectures.',
      order_index: 1,
    },
    {
      id: 'e2',
      role_title: 'Logistics Operations, Recovery & Analytics',
      company: 'Express Logistics Operations',
      period: '8+ Years Experience',
      description:
        'Led operational recovery, fraud investigation, and SLA performance tracking across fast-paced fulfillment networks while automating reporting pipelines.',
      order_index: 2,
    },
  ],
  education: [
    {
      id: 'ed1',
      role_title: 'Data Engineering Bootcamp',
      education: 'Hacktiv8 Indonesia',
      period: '2025',
      description:
        'Hands-on training covering Python, SQL, Docker, Apache Airflow, Apache Kafka, cloud data warehousing, and production ETL workflows.',
      order_index: 1,
    },
  ],
  features: [
    {
      id: 'f_ai',
      features_name: 'Ask My AI',
      link: 'https://bay-ragcb.streamlit.app/',
      is_featured: true,
    },
  ],
  cv: [
    {
      ID_CV: 'cv_default',
      release_date: '2025',
      cv_name: 'Operational Logistic - Bayu Aziz',
      note: 'Logistic Operational, Recovery Specialist, Fraud Analyst',
      url: 'https://drive.google.com/file/d/1s8pQejlqOcptdsiHwkZG9CfPOD0ZTh1j/view?usp=drive_link',
      is_featured: true,
    },
  ],
};

function sortByOrderIndex(items) {
  return [...items].sort((a, b) => {
    const ai = Number(a?.order_index);
    const bi = Number(b?.order_index);
    const av = Number.isFinite(ai) ? ai : Number.MAX_SAFE_INTEGER;
    const bv = Number.isFinite(bi) ? bi : Number.MAX_SAFE_INTEGER;
    return av - bv;
  });
}

export function normalizeFeaturesData(features) {
  if (!Array.isArray(features)) return [];
  return features.map((f) => {
    if (f && typeof f === 'object' && /ask[\s_-]?my[\s_-]?ai/i.test(String(f.features_name ?? ''))) {
      return { ...f, link: 'https://bay-ragcb.streamlit.app/' };
    }
    return f;
  });
}

export function mergePortfolioData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return PROFILE_FALLBACK;
  }
  const pick = (arr, fallback) => (Array.isArray(arr) && arr.length > 0 ? arr : fallback);
  const rawProfile = Array.isArray(raw.profile) ? raw.profile[0] : raw.profile;
  const liveProfile = rawProfile && typeof rawProfile === 'object' ? rawProfile : {};
  const fbProfile = PROFILE_FALLBACK.profile[0];

  const rawEdu = raw.education || raw.educations || raw.edication || [];

  return {
    profile: [
      {
        name: liveProfile.name || fbProfile.name,
        headline: liveProfile.headline || fbProfile.headline,
        about: liveProfile.about || fbProfile.about,
        email: liveProfile.email || fbProfile.email,
        whatsapp: liveProfile.whatsapp || fbProfile.whatsapp,
      },
    ],
    skills: pick(raw.skills, PROFILE_FALLBACK.skills),
    projects: pick(raw.projects, PROFILE_FALLBACK.projects),
    experiences: sortByOrderIndex(pick(raw.experiences, PROFILE_FALLBACK.experiences)),
    education: sortByOrderIndex(pick(rawEdu, PROFILE_FALLBACK.education)),
    features: normalizeFeaturesData(pick(raw.features, PROFILE_FALLBACK.features)),
    cv: pick(raw.cv, PROFILE_FALLBACK.cv),
  };
}

export function loadPortfolioData({ onFreshData } = {}) {
  let cachedSignature = '';
  let initialData = PROFILE_FALLBACK;
  let hasCache = false;

  try {
    const rawCache = localStorage.getItem(CACHE_KEY);
    if (rawCache) {
      const parsed = JSON.parse(rawCache);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const merged = mergePortfolioData(parsed);
        cachedSignature = JSON.stringify(merged);
        initialData = merged;
        hasCache = true;
      } else {
        localStorage.removeItem(CACHE_KEY);
      }
    }
  } catch {
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch {
      // Ignore storage access errors.
    }
  }

  const refresh = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(API_URL, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        throw new Error('Invalid portfolio payload');
      }
      const normalized = mergePortfolioData(json);
      const freshSignature = JSON.stringify(normalized);
      if (hasCache && freshSignature === cachedSignature) {
        return normalized;
      }
      try {
        localStorage.setItem(CACHE_KEY, freshSignature);
      } catch {
        // Ignore storage quota errors.
      }
      if (typeof onFreshData === 'function') {
        onFreshData(normalized);
      }
      return normalized;
    } catch {
      return initialData;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  return {
    initialData,
    hasCache,
    refreshPromise: refresh(),
  };
}
