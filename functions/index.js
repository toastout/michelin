// functions/index.js (v14.1 - '일일 닉네임' 고정 최종 수정)
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();

const generateRandomNickname = () => {
    const adjectives = [
        '행복한', '즐거운', '신나는', '설레는', '두근거리는', '기분 좋은', '만족스러운',
        '평화로운', '고요한', '나른한', '느긋한', '여유로운', '따스한', '포근한', '상쾌한',
        '명랑한', '해맑은', '사랑스러운', '다정한', '수줍은', '용감한', '씩씩한', '희망찬',
        '뭉클한', '아련한', '짜릿한', '의젓한', '천진난만한', '산뜻한', '쾌활한', '기특한',
        '해사한', '소곤거리는', '동글동글한', '폭신한', '말랑말랑한', '보송보송한', '매끈한',
        '몽글몽글한', '반짝이는', '투명한', '아기자기한', '조그만', '오밀조밀한', '가느다란',
        '하늘하늘한', '나풀거리는', '오동통한', '말랑쫀득한', '솜사탕같은', '조랭이떡같은',
        '포동포동한', '삐뚤빼뚤한', '알록달록한', '무지갯빛', '햇살같은', '달빛같은',
        '별빛같은', '눈부신', '은은한', '새하얀', '노란빛의', '분홍빛의', '연두빛의',
        '하늘빛의', '보랏빛의', '영롱한', '새벽녘의', '저녁노을빛', '찬란한', '화사한',
        '청아한', '티없이 맑은', '달콤한', '상큼한', '새콤달콤한', '향긋한', '은은한 향기의',
        '시원한', '달짝지근한', '고소한', '쌉쌀한', '사르르 녹는', '자유로운', '낭만적인',
        '신비로운', '꿈꾸는', '장난기 많은', '호기심 많은', '엉뚱한', '슬기로운', '지혜로운',
        '똑똑한', '상냥한', '우아한', '게으른', '부지런한', '대담한', '엉뚱발랄한',
        '치명적인', '도도한', '고운', '단아한', '아리따운', '세련된', '매혹적인',
        '섬세한', '미묘한', '요상한', '심오한', '앙큼한', '앙증맞은', '새초롬한', '시크한',
        '꽃과 같은', '풀잎같은', '이슬같은', '바람같은', '구름같은', '바다같은', '숲속의',
        '강아지같은', '고양이같은', '다람쥐같은', '토끼같은', '병아리같은', '나비같은',
        '새싹같은', '밤하늘의', '우주를 유영하는', '살랑이는', '깡총 뛰는', '마법의',
        '비밀스러운', '소중한', '특별한', '작고 소중한', '세상에 하나뿐인', '이야기가있는',
        '전설속의', '시간을 넘어서는', '오묘한', '아름다운', '재롱부리는', '개구쟁이같은',
        '깔깔대는', '헤헤거리는', '까부는'
    ];
    return `${adjectives[Math.floor(Math.random() * adjectives.length)]} 펠시`;
};

exports.logStatus = onCall(async (request) => {
    const { userId, status } = request.data;
    if (!userId || !status) {
        throw new HttpsError('invalid-argument', '필요한 정보가 누락되었습니다.');
    }

    const db = getFirestore();
    const today = new Date(new Date().getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const logRef = db.collection('pelsi_logs').doc(today);

    let nickname = '';
    const logDoc = await logRef.get();
    
    // '오늘의 방문자 명단'에서 내 닉네임 찾기
    if (logDoc.exists && logDoc.data().nicknames && logDoc.data().nicknames[userId]) {
        nickname = logDoc.data().nicknames[userId];
    } else {
        // 명단에 없으면 새로 만들고, 명단에 추가
        nickname = generateRandomNickname();
        await logRef.set({
            nicknames: { [userId]: nickname }
        }, { merge: true });
    }
    
    const newLog = {
        userId: userId,
        nickname: nickname,
        status: status,
        timestamp: new Date()
    };

    await logRef.set({
        logs: FieldValue.arrayUnion(newLog)
    }, { merge: true });

    return { success: true, nickname: nickname };
});


exports.archiveYesterdayLogs = onSchedule({ schedule: '0 0 * * *', timeZone: 'Asia/Seoul' }, async (event) => {
    const db = getFirestore();
    const yesterday = new Date(new Date().getTime() + 9 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const logRef = db.collection('pelsi_logs').doc(yesterday);
    const archiveRef = db.collection('pelsi_archives').doc(yesterday);
    
    const logDoc = await logRef.get();
    if (logDoc.exists) {
        await archiveRef.set(logDoc.data());
        console.log(`Successfully archived logs for ${yesterday}`);
    }
    return null;
});

exports.resetTodayLogs = onCall(async (request) => {
    const { adminPassword } = request.data;
    const ACTUAL_ADMIN_PASSWORD = "burnout"; 

    if (adminPassword !== ACTUAL_ADMIN_PASSWORD) {
        throw new HttpsError('permission-denied', '관리자 암호가 올바르지 않습니다.');
    }
    
    const db = getFirestore();
    const today = new Date(new Date().getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const logRef = db.collection('pelsi_logs').doc(today);

    await logRef.set({ logs: [], nicknames: {} });
    
    return { success: true, message: '오늘의 로그가 초기화되었습니다.' };
});