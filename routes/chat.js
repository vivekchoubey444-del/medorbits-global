const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();

const directoryPath = path.join(__dirname, '..', 'data', 'global-directory.json');

function getDirectory() {
  try {
    return JSON.parse(fs.readFileSync(directoryPath, 'utf8'));
  } catch (_) {
    return { colleges: [], courses: [], jobs: [], disclaimer: '' };
  }
}

function findLocalAnswer(message) {
  const query = String(message || '').toLowerCase();
  const directory = getDirectory();

  if (/job|career|vacancy|employment|salary|work/.test(query)) {
    const matches = directory.jobs.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(query.replace(/[^a-z0-9 ]/g, '').trim()) ||
      /job|career|vacancy|employment|salary|work/.test(query)
    );
    const shown = matches.slice(0, 6);
    return {
      text: shown.length
        ? `Career and job pathways:\n\n${shown.map((item) => `• ${item.title} — ${item.sector}, ${item.region}. Requirements: ${item.requirements}. Official resource: ${item.source}`).join('\n\n')}\n\n${directory.disclaimer}`
        : 'No matching career record was found. Try “medical officer”, “nursing”, “software engineer”, or “management trainee”.',
      data: shown
    };
  }

  if (/course|mbbs|bds|nursing|engineering|llb|mba|eligib|requirement/.test(query)) {
    const matches = directory.courses.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(query.replace(/[^a-z0-9 ]/g, '').trim()) ||
      /course|eligib|requirement/.test(query)
    );
    const shown = matches.slice(0, 6);
    return {
      text: shown.length
        ? `Course and requirement information:\n\n${shown.map((item) => `• ${item.name} (${item.level}, ${item.field}) — ${item.requirements}. Official resource: ${item.source}`).join('\n\n')}\n\n${directory.disclaimer}`
        : 'No matching course record was found.',
      data: shown
    };
  }

  if (/college|university|institution|campus|admission/.test(query)) {
    const matches = directory.colleges.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(query.replace(/[^a-z0-9 ]/g, '').trim()) ||
      /college|university|institution|campus|admission/.test(query)
    );
    const shown = matches.slice(0, 6);
    return {
      text: shown.length
        ? `Selected institutions:\n\n${shown.map((item) => `• ${item.name} — ${item.city}, ${item.country}. Area: ${item.area}. Courses: ${item.courses.join(', ')}. Official website: ${item.source}`).join('\n\n')}\n\n${directory.disclaimer}`
        : 'No matching institution record was found.',
      data: shown
    };
  }

  if (/hello|hi\b|help|what can/.test(query)) {
    return {
      text: 'I can help with college and university options, course requirements, admission planning, jobs, career requirements, official-source links, and downloadable summaries. Ask me about MBBS, BDS, nursing, engineering, a country, or a job title.',
      data: []
    };
  }

  return {
    text: `I found general MedOrbits guidance, but I need a more specific topic. Try asking about:\n• colleges or universities\n• MBBS, BDS, nursing or engineering\n• admission requirements\n• healthcare, technology or management jobs\n• scholarships and official documents`,
    data: []
  };
}

async function askOpenAI(message, context) {
  if (!process.env.OPENAI_API_KEY) return null;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content: 'You are the MedOrbits educational information assistant. Use only general or repository-provided facts, label unverified information clearly, and never claim to guarantee admissions, jobs, visas or fees.'
        },
        ...(Array.isArray(context) ? context.slice(-8) : []).map((item) => ({
          role: item.role === 'assistant' ? 'assistant' : 'user',
          content: String(item.content || '').slice(0, 3000)
        })),
        { role: 'user', content: String(message).slice(0, 12000) }
      ]
    })
  });
  if (!response.ok) throw new Error(`OpenAI request failed: ${response.status}`);
  const payload = await response.json();
  return payload.choices?.[0]?.message?.content?.trim() || null;
}

router.post('/chat', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 12000) : '';
  if (!message) {
    return res.status(400).json({ success: false, error: 'Message is required.' });
  }

  const local = findLocalAnswer(message);
  let text = local.text;
  let source = 'repository';

  try {
    const aiText = await askOpenAI(message, req.body.context);
    if (aiText) {
      text = aiText;
      source = 'openai';
    }
  } catch (error) {
    text = local.text;
    source = 'repository-fallback';
  }

  res.json({
    success: true,
    text,
    source,
    data: local.data,
    suggestedActions: [
      { label: 'Download answer', action: 'download' },
      { label: 'Submit enquiry', action: 'enquiry' },
      { label: 'View colleges', action: 'colleges' },
      { label: 'View courses', action: 'courses' },
      { label: 'View jobs', action: 'jobs' }
    ]
  });
});

router.post('/chat/export', (req, res) => {
  const title = String(req.body?.title || 'MedOrbits Chat Summary').slice(0, 120);
  const content = String(req.body?.content || '').slice(0, 50000);
  if (!content) return res.status(400).json({ success: false, error: 'Content is required.' });

  res.setHeader('Content-Disposition', `attachment; filename="${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt"`);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(`${title}\nGenerated: ${new Date().toISOString()}\n\n${content}\n\nImportant: Verify admission, eligibility, fees and vacancies with the relevant official authority.\n`);
});

module.exports = router;
