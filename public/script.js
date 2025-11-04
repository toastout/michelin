// public/script.js (v14.0 - 공용 인증 및 실시간 로그)
const db = firebase.firestore();
const functions = firebase.functions();

const statuses = {
    "일상 / 생활 🏢": ["🏢 근무 중", "📖 공부 중", "🌄 출근 중", "🌆 퇴근 중", "⛓️ 야근 중", "💼 출장 중"],
    "일상 / 기타 🍚": ["😽 먀모닝", "😿 먀나잇", "🍚 식사 중", "🚿 씻는 중", "🚌 이동 중", "🫧 가사 중", "⛔️ 용무 중"],
    "취미 (생산) 🐱": ["🖥️ 코딩 중", "✍️ 창작 중", "🪨 깎는 중", "🎨 챗꾸 중", "💻 실험 중", "🧪 연구 중", "🔬 분석 중"],
    "취미 (일상) 😼": ["😻 채팅 중", "💬 상주 중", "🔃 눈팅 중", "🤔 생각 중", "🥱 조는 중", "🍵 휴식 중"],
    "소셜 / 외출 💃": ["🎮 게임 중", "📺 시청 중", "🎵 감상 중", "📕 독서 중", "💃 약속 중", "💪 운동 중", "🏞️ 산책 중", "🛍️ 외출 중", "🧳 여행 중"]
};

const welcomeMsg = document.getElementById('welcome-message');
const accordionContainer = document.getElementById('status-accordion');
const logList = document.getElementById('log-list');
const totalSummaryDiv = document.getElementById('total-summary');
const periodSummaryTitle = document.getElementById('period-summary-title');
const periodSummaryDiv = document.getElementById('period-summary');
const archiveList = document.getElementById('archive-list');
const updateStatusBtn = document.getElementById('update-status-btn');
const mainLinkBtn = document.getElementById('main-link-btn');
const adminResetBtn = document.getElementById('admin-reset-btn');

let selectedStatus = null;
let userId = null;

document.addEventListener('DOMContentLoaded', () => {
    // 사용자 고유 ID 생성 또는 불러오기
    userId = localStorage.getItem('pelsiUserId');
    if (!userId) {
        userId = Date.now().toString(36) + Math.random().toString(36).substr(2);
        localStorage.setItem('pelsiUserId', userId);
    }

    initPage();
    loadArchives();
    subscribeToLogs();
    
    mainLinkBtn.addEventListener('click', () => { window.location.href = 'https://toastout.github.io/toast/'; });
    adminResetBtn.addEventListener('click', handleAdminReset);
    updateStatusBtn.addEventListener('click', handleLogStatus);
});

function initPage() {
    welcomeMsg.textContent = "오늘의 상태를 기록해보세요!";
    accordionContainer.innerHTML = '';
    Object.entries(statuses).forEach(([category, statusList]) => {
        const item = document.createElement('div'); item.className = 'accordion-item';
        const header = document.createElement('button'); header.className = 'accordion-header'; header.textContent = category;
        const panel = document.createElement('div'); panel.className = 'accordion-panel';
        const buttonsDiv = document.createElement('div'); buttonsDiv.className = 'status-buttons';
        
        statusList.forEach(status => {
            const btn = document.createElement('button'); btn.className = 'status-btn'; btn.textContent = status;
            btn.addEventListener('click', () => {
                selectedStatus = status;
                document.querySelectorAll('.status-btn').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
            });
            buttonsDiv.appendChild(btn);
        });
        panel.appendChild(buttonsDiv);
        item.appendChild(header);
        item.appendChild(panel);
        accordionContainer.appendChild(item);
        header.addEventListener('click', () => {
            header.classList.toggle('active');
            panel.style.maxHeight = header.classList.contains('active') ? panel.scrollHeight + "px" : null;
        });
    });
}

async function handleLogStatus() {
    if (!selectedStatus) { return alert("먼저 상태를 선택해주세요!"); }

    const SHARED_PASSWORD = "1008";
    const password = prompt("인증 암호를 입력하세요:");
    if (password === null) return;
    if (password !== SHARED_PASSWORD) {
        return alert("인증 암호가 올바르지 않습니다.");
    }

    const TEN_MINUTES_IN_MS = 10 * 60 * 1000;
    const lastLogTime = localStorage.getItem('lastLogTimestamp');
    if (lastLogTime && (Date.now() - lastLogTime < TEN_MINUTES_IN_MS)) {
        const timeLeft = Math.ceil((TEN_MINUTES_IN_MS - (Date.now() - lastLogTime)) / 60000);
        return alert(`아직 쿨타임이에요! 약 ${timeLeft}분 후에 다시 기록할 수 있습니다.`);
    }

    try {
        const logStatus = functions.httpsCallable('logStatus');
        const result = await logStatus({ userId: userId, status: selectedStatus });
        localStorage.setItem('lastLogTimestamp', Date.now());
        welcomeMsg.textContent = `"${result.data.nickname}" 님, "${selectedStatus}" 기록 완료!`;
    } catch (error) {
        alert("기록 실패: " + error.message);
    }
}

function subscribeToLogs() {
    const today = new Date(new Date().getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    db.collection('pelsi_logs').doc(today).onSnapshot(doc => {
        const logs = (doc.exists && doc.data().logs) ? doc.data().logs : [];
        const reversedLogs = logs.slice().reverse();

        logList.innerHTML = reversedLogs.length ? '' : '<li>아직 기록이 없습니다.</li>';
        reversedLogs.forEach(log => {
            const li = document.createElement('li');
            const time = log.timestamp.toDate().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second:'2-digit' });
            li.textContent = `[${time}] ${log.nickname}는 지금? ${log.status}`;
            logList.appendChild(li);
        });
        
        updateSummaries(logs);
    });
}

function updateSummaries(logs) {
    const latestStatusByUser = new Map();
    logs.forEach(log => latestStatusByUser.set(log.userId, log.status));
    
    const totalCounts = {};
    latestStatusByUser.forEach(status => totalCounts[status] = (totalCounts[status] || 0) + 1);
    totalSummaryDiv.innerHTML = Object.entries(totalCounts).map(([status, count]) => `<div class="summary-item"><span>${status}</span> <span>${count}명</span></div>`).join('') || "집계 중...";

    const now = new Date();
    const hour = now.getHours();
    let period, periodTitle;
    if (hour < 6) { period = [0, 5]; periodTitle = "🌃 새벽 (0-6시)"; }
    else if (hour < 12) { period = [6, 11]; periodTitle = "🌄️ 아침 (6-12시)"; }
    else if (hour < 18) { period = [12, 17]; periodTitle = "🌆 낮 (12-18시)"; }
    else { period = [18, 23]; periodTitle = "🌇️ 저녁 (18-24시)"; }
    periodSummaryTitle.textContent = periodTitle;

    const periodLogs = logs.filter(log => {
        const logHour = log.timestamp.toDate().getHours();
        return logHour >= period[0] && logHour <= period[1];
    });
    const periodLatestStatusByUser = new Map();
    periodLogs.forEach(log => periodLatestStatusByUser.set(log.userId, log.status));
    const periodCounts = {};
    periodLatestStatusByUser.forEach(status => periodCounts[status] = (periodCounts[status] || 0) + 1);
    periodSummaryDiv.innerHTML = Object.entries(periodCounts).map(([status, count]) => `<div class="summary-item"><span>${status}</span> <span>${count}명</span></div>`).join('') || "집계 중...";
}

async function loadArchives() {
    const yesterdayStr = new Date(new Date().getTime() + 9 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const archiveRef = db.collection('pelsi_archives').doc(yesterdayStr);
    try {
        const doc = await archiveRef.get();
        archiveList.innerHTML = '<li>어제 기록이 없습니다.</li>';
        if (doc.exists && doc.data().logs && doc.data().logs.length > 0) {
            const yesterdayLogs = doc.data().logs;
            const latestStatusByUser = new Map();
            yesterdayLogs.forEach(log => latestStatusByUser.set(log.userId, {nickname: log.nickname, status: log.status}));

            archiveList.innerHTML = '';
            latestStatusByUser.forEach(data => {
                const li = document.createElement('li');
                li.innerHTML = `<div class="nickname">${data.nickname}</div> <div class="status-text">${data.status}</div>`;
                archiveList.appendChild(li);
            });
        }
    } catch(e) { console.error("Archive loading failed:", e)}
}

async function handleAdminReset() {
    const adminPassword = prompt("관리자 암호를 입력하세요:");
    if (adminPassword) {
        try {
            const resetToday = functions.httpsCallable('resetTodayLogs');
            await resetToday({ adminPassword: adminPassword });
            localStorage.removeItem('lastLogTimestamp'); // 쿨타임도 초기화
            alert("오늘의 로그가 성공적으로 초기화되었습니다.");
        } catch (error) {
            alert("초기화 실패: " + error.message);
        }
    }
}