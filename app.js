const STORAGE_KEY = 'membership_cards';

let stores = [];
let currentStoreId = null;
let currentEditingCardId = null;
let confirmCallback = null;

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function loadData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        stores = JSON.parse(data);
    }
}

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stores));
}

function formatDate(dateStr) {
    if (!dateStr) return '永久有效';
    const date = new Date(dateStr);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function isExpired(dateStr) {
    if (!dateStr) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiredDate = new Date(dateStr);
    expiredDate.setHours(0, 0, 0, 0);
    return expiredDate < today;
}

function isExpiringSoon(dateStr) {
    if (!dateStr) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiredDate = new Date(dateStr);
    expiredDate.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((expiredDate - today) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 7;
}

function isExpiringWithinMonth(dateStr) {
    if (!dateStr) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiredDate = new Date(dateStr);
    expiredDate.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((expiredDate - today) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 30;
}

function getSoonestExpiredDate(cards) {
    const validCards = cards.filter(card => card.expiredDate && !isExpired(card.expiredDate));
    if (validCards.length === 0) return null;
    validCards.sort((a, b) => new Date(a.expiredDate) - new Date(b.expiredDate));
    return validCards[0].expiredDate;
}

function renderStoreList() {
    const listEl = document.getElementById('store-list');
    const emptyEl = document.getElementById('empty-state');
    const allCardsSection = document.getElementById('all-cards-section');

    if (stores.length === 0) {
        listEl.innerHTML = '';
        allCardsSection.classList.add('hidden');
        emptyEl.classList.remove('hidden');
        return;
    }

    emptyEl.classList.add('hidden');
    allCardsSection.classList.add('hidden');

    listEl.innerHTML = stores.map(store => {
        const cards = store.cards || [];
        const cardCount = cards.length;
        const hasExpiringWithinMonth = cards.some(card => isExpiringWithinMonth(card.expiredDate));
        
        let summaryText = '';
        if (cardCount === 0) {
            summaryText = '暂无卡种';
        } else {
            const timesCards = cards.filter(c => c.type === 'times' && c.balance !== null && c.balance !== undefined);
            const moneyCards = cards.filter(c => c.type === 'money' && c.balance !== null && c.balance !== undefined);
            const parts = [];
            if (timesCards.length > 0) {
                const totalTimes = timesCards.reduce((sum, c) => sum + c.balance, 0);
                parts.push(`${totalTimes}次`);
            }
            if (moneyCards.length > 0) {
                const totalMoney = moneyCards.reduce((sum, c) => sum + c.balance, 0);
                parts.push(`¥${totalMoney}`);
            }
            summaryText = parts.length > 0 ? parts.join(' / ') : `${cardCount}张卡`;
        }

        const soonestDate = getSoonestExpiredDate(cards);
        let expiredText = '';
        if (soonestDate) {
            expiredText = isExpired(soonestDate) ? '已过期' : formatDate(soonestDate);
        } else {
            expiredText = cardCount > 0 ? '永久有效' : '';
        }

        const cardsHtml = cards.map(card => {
            const isTimes = card.type === 'times';
            const hasBalance = card.balance !== null && card.balance !== undefined;
            const balanceText = hasBalance ? (isTimes ? `${card.balance}次` : `¥${card.balance}`) : '';
            const isEmpty = hasBalance && card.balance <= 0;
            const expiredClass = card.expiredDate ? (isExpired(card.expiredDate) ? 'expired' : isExpiringSoon(card.expiredDate) ? 'warning' : '') : '';
            const expiredText2 = card.expiredDate ? (isExpired(card.expiredDate) ? '已过期' : formatDate(card.expiredDate)) : '';
            const expiringSoon = isExpiringWithinMonth(card.expiredDate);

            return `
                <div class="mini-card ${expiringSoon ? 'expiring-soon' : ''}">
                    <div class="mini-card-left">
                        <span class="mini-card-name">${escapeHtml(card.name)}</span>
                        ${expiredText2 ? `<span class="mini-card-expired ${expiredClass}">${expiredText2}</span>` : ''}
                    </div>
                    ${hasBalance ? `<span class="mini-card-balance ${card.type} ${isEmpty ? 'empty' : ''}">${balanceText}</span>` : ''}
                </div>
            `;
        }).join('');

        return `
            <div class="store-card" data-store-id="${store.id}">
                <div class="store-card-header">
                    <div class="store-name">${escapeHtml(store.name)}</div>
                    <div class="store-summary">
                        <span class="store-balance">${summaryText}</span>
                        ${expiredText ? `<span class="store-expired ${isExpired(soonestDate) ? 'expired' : isExpiringSoon(soonestDate) ? 'warning' : ''}">${expiredText}</span>` : ''}
                    </div>
                </div>
                <div class="store-cards">
                    ${cardsHtml}
                </div>
            </div>
        `;
    }).join('');

    listEl.querySelectorAll('.store-card').forEach(card => {
        card.addEventListener('click', () => {
            const storeId = card.dataset.storeId;
            openStoreDetail(storeId);
        });
    });
}

function renderCardList() {
    const store = stores.find(s => s.id === currentStoreId);
    if (!store) return;

    const listEl = document.getElementById('card-list');
    const emptyEl = document.getElementById('empty-cards');

    const cards = store.cards || [];
    cards.sort((a, b) => {
        if (!a.expiredDate && !b.expiredDate) return 0;
        if (!a.expiredDate) return 1;
        if (!b.expiredDate) return -1;
        return new Date(a.expiredDate) - new Date(b.expiredDate);
    });

    if (cards.length === 0) {
        listEl.innerHTML = '';
        emptyEl.classList.remove('hidden');
        return;
    }

    emptyEl.classList.add('hidden');
    listEl.innerHTML = cards.map(card => {
        const isTimes = card.type === 'times';
        const hasBalance = card.balance !== null && card.balance !== undefined;
        const balanceText = isTimes ? `${card.balance}次` : `¥${card.balance}`;
        const isEmpty = hasBalance && card.balance <= 0;
        const expiredClass = card.expiredDate ? (isExpired(card.expiredDate) ? 'expired' : isExpiringSoon(card.expiredDate) ? 'warning' : '') : '';
        const expiredText = card.expiredDate ? (isExpired(card.expiredDate) ? '已过期' : formatDate(card.expiredDate)) : '永久有效';
        const expiringWithinMonth = isExpiringWithinMonth(card.expiredDate);
        const balanceClass = hasBalance ? '' : 'hidden';
        const expiredDisplayClass = hasBalance ? '' : 'card-expired-large';

        return `
            <div class="card-item ${expiringWithinMonth ? 'expiring-soon' : ''}" data-card-id="${card.id}">
                <div class="card-item-header">
                    <div class="card-icon ${card.type}">
                        ${isTimes ? `
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <line x1="12" y1="8" x2="12" y2="16"></line>
                                <line x1="8" y1="12" x2="16" y2="12"></line>
                            </svg>
                        ` : `
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="1" x2="12" y2="23"></line>
                                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                            </svg>
                        `}
                    </div>
                    <span class="card-name">${escapeHtml(card.name)}</span>
                    <span class="card-type-badge">${isTimes ? '次卡' : '充值卡'}</span>
                </div>
                <div class="card-item-body">
                    <div class="card-balance ${card.type} ${isEmpty ? 'empty' : ''} ${balanceClass}">${balanceText}</div>
                    <div class="card-expired ${expiredClass} ${expiredDisplayClass}">${expiredText}</div>
                </div>
                <div class="card-actions">
                    <button class="btn-action btn-edit" data-action="edit">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                        编辑
                    </button>
                    <button class="btn-action btn-delete" data-action="delete">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                        删除
                    </button>
                </div>
            </div>
        `;
    }).join('');

    listEl.querySelectorAll('.card-item').forEach(item => {
        const cardId = item.dataset.cardId;
        item.querySelector('.btn-edit').addEventListener('click', (e) => {
            e.stopPropagation();
            openCardModal(cardId);
        });
        item.querySelector('.btn-delete').addEventListener('click', (e) => {
            e.stopPropagation();
            showConfirm('确定要删除这张卡种吗？', () => deleteCard(cardId));
        });
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showPage(pageId) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    document.getElementById(pageId).classList.add('active');
}

function openStoreDetail(storeId) {
    currentStoreId = storeId;
    const store = stores.find(s => s.id === storeId);
    if (store) {
        const titleInput = document.getElementById('store-title-input');
        titleInput.value = store.name;
        titleInput.disabled = true;
    }
    renderCardList();
    showPage('store-detail-page');
    document.getElementById('store-detail-page').classList.add('slide-in');
}

function closeStoreDetail() {
    currentStoreId = null;
    renderStoreList();
    showPage('store-list-page');
}

function saveStoreName() {
    const titleInput = document.getElementById('store-title-input');
    const newName = titleInput.value.trim();
    if (!newName) {
        alert('请输入店铺名称');
        return;
    }
    const store = stores.find(s => s.id === currentStoreId);
    if (store) {
        store.name = newName;
        saveData();
        titleInput.disabled = true;
    }
}

function toggleEditStoreName() {
    const titleInput = document.getElementById('store-title-input');
    if (titleInput.disabled) {
        titleInput.disabled = false;
        titleInput.focus();
    } else {
        saveStoreName();
    }
}

function openCardModal(cardId = null) {
    currentEditingCardId = cardId;
    const modal = document.getElementById('card-modal');
    const form = document.getElementById('card-form');
    const title = document.getElementById('modal-title');
    const typeInput = document.getElementById('card-type');
    const balanceLabel = document.getElementById('balance-label');

    form.reset();
    typeInput.value = 'times';
    updateTypeButtons('times');

    if (cardId) {
        const store = stores.find(s => s.id === currentStoreId);
        const card = store.cards.find(c => c.id === cardId);
        if (card) {
            title.textContent = '编辑卡种';
            document.getElementById('card-name').value = card.name;
            typeInput.value = card.type;
            updateTypeButtons(card.type);
            document.getElementById('card-balance').value = card.balance !== null ? card.balance : '';
            document.getElementById('card-expired').value = card.expiredDate || '';
            document.getElementById('card-id').value = card.id;
        }
    } else {
        title.textContent = '添加卡种';
        document.getElementById('card-id').value = '';
    }

    modal.classList.remove('hidden');
}

function closeCardModal() {
    currentEditingCardId = null;
    document.getElementById('card-modal').classList.add('hidden');
}

function updateTypeButtons(type) {
    const buttons = document.querySelectorAll('.type-btn');
    const balanceLabel = document.getElementById('balance-label');
    const balanceInput = document.getElementById('card-balance');

    buttons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.type === type);
    });

    if (type === 'times') {
        balanceLabel.textContent = '剩余次数（可选）';
        balanceInput.placeholder = '不填可留空';
        balanceInput.min = '0';
    } else {
        balanceLabel.textContent = '余额（可选）';
        balanceInput.placeholder = '不填可留空';
        balanceInput.min = '0';
        balanceInput.step = '0.01';
    }

    document.getElementById('card-type').value = type;
}

function saveCard(e) {
    e.preventDefault();

    const name = document.getElementById('card-name').value.trim();
    const type = document.getElementById('card-type').value;
    const balanceInput = document.getElementById('card-balance').value;
    const balance = balanceInput !== '' ? parseFloat(balanceInput) : null;
    const expiredDate = document.getElementById('card-expired').value || null;
    const cardId = document.getElementById('card-id').value;

    if (!name) {
        alert('请输入卡种名称');
        return;
    }

    const store = stores.find(s => s.id === currentStoreId);
    if (!store) return;

    if (cardId) {
        const cardIndex = store.cards.findIndex(c => c.id === cardId);
        if (cardIndex !== -1) {
            store.cards[cardIndex] = {
                ...store.cards[cardIndex],
                name,
                type,
                balance,
                expiredDate,
                updatedAt: Date.now()
            };
        }
    } else {
        const newCard = {
            id: generateId(),
            name,
            type,
            balance,
            expiredDate,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        store.cards = store.cards || [];
        store.cards.push(newCard);
    }

    saveData();
    renderCardList();
    closeCardModal();
}

function deleteCard(cardId) {
    const store = stores.find(s => s.id === currentStoreId);
    if (!store) return;

    store.cards = store.cards.filter(c => c.id !== cardId);
    saveData();
    renderCardList();
}

function openStoreModal() {
    document.getElementById('store-form').reset();
    document.getElementById('store-modal').classList.remove('hidden');
}

function closeStoreModal() {
    document.getElementById('store-modal').classList.add('hidden');
}

function addStore(e) {
    e.preventDefault();

    const name = document.getElementById('store-name').value.trim();
    if (!name) {
        alert('请输入店铺名称');
        return;
    }

    const newStore = {
        id: generateId(),
        name,
        createdAt: Date.now(),
        cards: []
    };

    stores.push(newStore);
    saveData();
    renderStoreList();
    closeStoreModal();
}

function deleteStore() {
    showConfirm('确定要删除这个店铺吗？所有卡种将会被删除，此操作无法撤销。', () => {
        stores = stores.filter(s => s.id !== currentStoreId);
        saveData();
        closeStoreDetail();
    });
}

function showConfirm(message, callback) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-message').textContent = message;
    confirmCallback = callback;
    modal.classList.remove('hidden');
}

function hideConfirm() {
    document.getElementById('confirm-modal').classList.add('hidden');
    confirmCallback = null;
}

function exportData() {
    const data = {
        version: 1,
        exportedAt: new Date().toISOString(),
        stores: stores
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `会员卡备份_${new Date().toLocaleDateString('zh-CN').replace(/\//g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function importData(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (data.stores && Array.isArray(data.stores)) {
                showConfirm(`确定要导入${data.stores.length}个店铺吗？现有数据将被覆盖。`, () => {
                    stores = data.stores;
                    saveData();
                    renderStoreList();
                });
            } else {
                alert('文件格式不正确');
            }
        } catch (err) {
            alert('文件读取失败');
        }
    };
    reader.readAsText(file);
}

function init() {
    loadData();
    renderStoreList();

    document.getElementById('add-store-btn').addEventListener('click', openStoreModal);
    document.getElementById('back-btn').addEventListener('click', closeStoreDetail);
    document.getElementById('delete-store-btn').addEventListener('click', deleteStore);
    document.getElementById('add-card-btn').addEventListener('click', () => openCardModal());
    document.getElementById('close-modal-btn').addEventListener('click', closeCardModal);
    document.getElementById('cancel-btn').addEventListener('click', closeCardModal);
    document.getElementById('card-form').addEventListener('submit', saveCard);
    document.getElementById('store-form').addEventListener('submit', addStore);
    document.getElementById('close-store-modal').addEventListener('click', closeStoreModal);
    document.getElementById('store-cancel').addEventListener('click', closeStoreModal);
    document.getElementById('confirm-cancel').addEventListener('click', hideConfirm);
    document.getElementById('confirm-ok').addEventListener('click', () => {
        if (confirmCallback) confirmCallback();
        hideConfirm();
    });

    document.querySelectorAll('.type-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            updateTypeButtons(btn.dataset.type);
        });
    });

    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', () => {
            closeCardModal();
            closeStoreModal();
            hideConfirm();
        });
    });

    document.getElementById('export-btn').addEventListener('click', exportData);
    document.getElementById('import-btn').addEventListener('click', () => {
        document.getElementById('import-file').click();
    });
    document.getElementById('import-file').addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            importData(e.target.files[0]);
            e.target.value = '';
        }
    });

    document.getElementById('edit-store-name-btn').addEventListener('click', toggleEditStoreName);
    document.getElementById('store-title-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            saveStoreName();
        }
    });
    document.getElementById('store-title-input').addEventListener('blur', () => {
        const titleInput = document.getElementById('store-title-input');
        if (!titleInput.disabled) {
            saveStoreName();
        }
    });

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
}

document.addEventListener('DOMContentLoaded', init);
