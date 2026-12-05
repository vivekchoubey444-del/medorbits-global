// Career guidance and job opportunities

document.addEventListener('DOMContentLoaded', () => {
    loadJobs();
    loadPathways();
});

// Load job opportunities
async function loadJobs() {
    try {
        const data = await apiCall('/careers/jobs');
        displayJobs(data.jobs || []);
    } catch (error) {
        console.error('Failed to load jobs:', error);
    }
}

// Display jobs
function displayJobs(jobs) {
    const container = document.getElementById('jobsGrid');
    if (!container) return;
    
    container.innerHTML = jobs.map(job => `
        <div class="job-card">
            <h3>${job.title}</h3>
            <div class="job-company">${job.company}</div>
            <div class="job-salary">${formatCurrency(job.salary)}</div>
            <p>${job.description}</p>
            <button class="btn" onclick="applyJob('${job.id}')">Apply Now</button>
        </div>
    `).join('');
}

// Load career pathways
async function loadPathways() {
    try {
        const data = await apiCall('/careers/pathways');
        displayPathways(data.pathways || []);
    } catch (error) {
        console.error('Failed to load pathways:', error);
    }
}

// Display career pathways
function displayPathways(pathways) {
    const container = document.getElementById('pathwaysList');
    if (!container) return;
    
    container.innerHTML = pathways.map(pathway => `
        <div class="pathway-card" onclick="viewPathway('${pathway.id}')">
            <h3>${pathway.name}</h3>
            <p>${pathway.description}</p>
            <small>${pathway.courses} courses</small>
        </div>
    `).join('');
}

// View pathway details
function viewPathway(id) {
    window.location.href = `/pages/pathway-detail.html?id=${id}`;
}

// Apply for job
async function applyJob(jobId) {
    try {
        await apiCall('/careers/apply', 'POST', { jobId });
        showNotification('Success', 'Application submitted successfully', 'success');
    } catch (error) {
        console.error('Failed to apply:', error);
        showNotification('Error', 'Failed to apply for job', 'error');
    }
}
