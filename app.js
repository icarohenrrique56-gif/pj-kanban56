// app.js - Lógica do Kanban PCM System

let taskToDeleteId = null; // Variável global para exclusão

document.addEventListener('DOMContentLoaded', () => {
    
    // Validações iniciais
    if (typeof firebase === 'undefined') {
        console.error('❌ ERRO: Firebase não foi carregado!');
        alert('Erro ao carregar Firebase. Verifique o console (F12).');
        return;let db, auth, currentUser, currentTasks = [];

    }

    if (!firebase.database || !firebase.auth) {
        console.error('❌ ERRO: Firebase Database ou Auth não disponível!');
        return;
    }

    console.log('✅ Firebase carregado');

    // Inicializa referências
    db = firebase.database();
    auth = firebase.auth();

    // Monitora autenticação
    auth.onAuthStateChanged((user) => {
        if (user) {
            console.log('✅ Usuário autenticado:', user.email);
            currentUser = user;
            document.getElementById('user-email-display').textContent = user.email;
            loadTasks();
            updateAuthUI(user);
        } else {
            console.log('❌ Usuário não autenticado. Redirecionando...');
            // Se estivermos na página index, redireciona para o login.
            if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/' ) {
                window.location.href = 'login.html';
            } else {
                updateAuthUI(null);
            }
        }
    });

    // Event Listeners
    setupEventListeners();

    // Fallback: força atualização UI após 500ms se for necessário
    setTimeout(() => {
        const user = auth.currentUser;
        if (user && !document.getElementById('add-task-btn').disabled) {
            console.log('✅ Botão Nova OS já habilitado (updateAuthUI funcionou)');
        } else if (user) {
            console.log('⚠️ Fallback: habilitando Nova OS manualmente');
            updateAuthUI(user);
        }
    }, 500);
});

// ============= SETUP EVENTOS =============

function setupEventListeners() {
    // Botão Adicionar Tarefa
    const addTaskBtn = document.getElementById('add-task-btn');
    if (addTaskBtn) {
        addTaskBtn.addEventListener('click', () => openTaskModal(null)); // Passa null para indicar "novo"
    }

    // Botão Logout
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }

    // Formulário de Tarefa
    const taskForm = document.getElementById('task-form');
    if (taskForm) {
        taskForm.addEventListener('submit', saveTask);
    }

    // Filtro de Prioridade
    const filterSelect = document.getElementById('header-priority-select');
    if (filterSelect) {
        filterSelect.addEventListener('change', filterTasks);
    }

    // NOVO: Barra de Pesquisa
    const searchBar = document.getElementById('search-bar');
    if (searchBar) {
        searchBar.addEventListener('input', filterTasks);
    }

    // NOVO: Botão de Logs
    const logsBtn = document.getElementById('btn-logs');
    if (logsBtn) {
        logsBtn.addEventListener('click', openLogsModal);
    }

    // NOVO: Upload CSV
    const csvUpload = document.getElementById('csv-upload');
    if (csvUpload) {
        csvUpload.addEventListener('change', handleCsvUpload);
    }

    // NOVO: Modal de Exclusão
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    if (cancelDeleteBtn) {
        cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    }
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', confirmDelete);
    }

    console.log('✅ Event listeners configurados');
}

// Atualiza UI baseada no estado de autenticação
function updateAuthUI(user) {
    const addTaskBtn = document.getElementById('add-task-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const userEmailDisplay = document.getElementById('user-email-display');
    const btnLogs = document.getElementById('btn-logs'); // NOVO

    if (user) {
        if (addTaskBtn) addTaskBtn.disabled = false;
        if (logoutBtn) logoutBtn.style.display = 'inline';
        if (userEmailDisplay) userEmailDisplay.textContent = user.email;
        if (btnLogs) btnLogs.classList.remove('hidden'); // NOVO: Mostrar botão de logs
    } else {
        if (addTaskBtn) addTaskBtn.disabled = true;
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (userEmailDisplay) userEmailDisplay.textContent = '...';
        if (btnLogs) btnLogs.classList.add('hidden'); // NOVO: Esconder botão de logs
    }
}

// ============= TAREFAS =============

function loadTasks() {
    if (!currentUser) return;

    console.log('➜ Carregando tarefas...');

    db.ref('tasks').orderByChild('userId').equalTo(currentUser.uid)
        .on('value', (snapshot) => {
            currentTasks = [];
            if (snapshot.val()) {
                Object.keys(snapshot.val()).forEach(key => {
                    currentTasks.push({
                        id: key,
                        ...snapshot.val()[key]
                    });
                });
            }
            console.log(`✅ ${currentTasks.length} tarefas carregadas`);
            renderBoard(); // ATUALIZADO
        }, (error) => {
            console.error('❌ Erro ao carregar tarefas:', error);
            showToast('Erro ao carregar tarefas', 'error');
        });
}

// ATUALIZADO: Renderiza o quadro com base nos filtros
function renderBoard() {
    // Limpar colunas
    ['col-restaurar', 'col-diagnostico', 'col-restauracao', 'col-teste', 'col-pronto'].forEach(colId => {
        const col = document.getElementById(colId);
        if (col) col.innerHTML = '';
    });

    // Obter filtros
    const priorityFilter = document.getElementById('header-priority-select').value;
    const searchTerm = document.getElementById('search-bar').value.toLowerCase();

    // Aplicar filtros
    let filteredTasks = currentTasks;

    if (searchTerm) {
        filteredTasks = filteredTasks.filter(t => 
            (t.title && t.title.toLowerCase().includes(searchTerm)) ||
            (t.idOS && t.idOS.toLowerCase().includes(searchTerm)) ||
            (t.owner && t.owner.toLowerCase().includes(searchTerm))
        );
    }

    if (priorityFilter !== 'all') {
        filteredTasks = filteredTasks.filter(t => t.priority === priorityFilter);
    }

    // Distribuir tarefas filtradas
    filteredTasks.forEach(task => {
        const col = document.getElementById(task.column);
        if (!col) return;

        const taskEl = createTaskElement(task);
        col.appendChild(taskEl);
    });

    // Atualizar contadores (agora com base nas tarefas filtradas)
    updateCounters(filteredTasks);
    
    // Inicializar Sortable (só na primeira vez)
    try { 
        // Verifica se a primeira coluna já foi inicializada
        const colRestaurar = document.getElementById('col-restaurar');
        if (colRestaurar && !colRestaurar._sortableInitialized) {
            setupSortable(); 
        }
    } catch (e) { console.warn('Sortable init falhou:', e); }
}


function createTaskElement(task) {
    const div = document.createElement('div');
    div.className = 'p-3 bg-white rounded border-l-4 shadow cursor-move hover:shadow-md transition-all';
    
    // Cor da borda por prioridade
    const borderColors = {
        high: 'border-red-500',
        medium: 'border-orange-500',
        low: 'border-blue-500'
    };
    div.classList.add(borderColors[task.priority] || 'border-gray-300');

    // ATUALIZADO: Layout do card para incluir Responsável e botão Excluir
    div.innerHTML = `
        <div class="flex justify-between items-start">
            <div class="flex-grow overflow-hidden pr-2">
                <div class="font-bold text-xs text-gray-500 mb-1 truncate" title="${task.idOS || 'N/A'}">${task.idOS || 'N/A'}</div>
                <div class="text-sm font-medium text-gray-800">${DOMPurify.sanitize(task.title)}</div>
            </div>
            <span class="text-xs px-2 py-1 rounded-full whitespace-nowrap ml-2 ${
                task.priority === 'high' ? 'bg-red-100 text-red-700' :
                task.priority === 'medium' ? 'bg-orange-100 text-orange-700' :
                'bg-blue-100 text-blue-700'
            }">
                ${task.priority === 'high' ? 'Alta' : task.priority === 'medium' ? 'Média' : 'Baixa'}
            </span>
        </div>
        <div class="flex justify-between items-center mt-3 pt-2 border-t border-gray-100">
            <span class="text-xs font-medium text-gray-500 truncate" title="${task.owner || 'Sem responsável'}">${task.owner || 'Sem responsável'}</span>
            <div class="flex gap-2">
                <button onclick="openTaskModal('${task.id}')" class="text-xs text-blue-600 hover:underline">Editar</button>
                <button onclick="openDeleteModal('${task.id}')" class="text-xs text-red-600 hover:underline">Excluir</button>
            </div>
        </div>
    `;

    // marca o elemento com id da task para uso pelo Sortable
    div.dataset.taskId = task.id;

    return div;
}

// ATUALIZADO: Aceita lista de tarefas para contagem (para filtros)
function updateCounters(tasksToCount) {
    // Se nenhum array for passado, usa o global (para contagem total, embora agora usemos filtrado)
    const tasks = tasksToCount || currentTasks;

    const counts = {
        'col-restaurar': 0,
        'col-diagnostico': 0,
        'col-restauracao': 0,
        'col-teste': 0,
        'col-pronto': 0
    };

    tasks.forEach(task => {
        if (counts[task.column] !== undefined) {
            counts[task.column]++;
        }
    });

    // ATUALIZADO: Pega a contagem global para mostrar o total (independente do filtro)
    const totalCounts = {
        'col-restaurar': 0,
        'col-diagnostico': 0,
        'col-restauracao': 0,
        'col-teste': 0,
        'col-pronto': 0
    };
    currentTasks.forEach(task => {
        if (totalCounts[task.column] !== undefined) {
            totalCounts[task.column]++;
        }
    });

    Object.keys(counts).forEach(colId => {
        const countEl = document.getElementById('count-' + colId);
        if (countEl) {
            // Mostra: "Filtrados / Total"
            countEl.textContent = `${counts[colId]} / ${totalCounts[colId]}`;
        }
    });
}

// ============= MODAL =============

// ATUALIZADO: Lida com "Novo" (taskId=null) e "Editar" (taskId preenchido)
function openTaskModal(taskId = null) {
    const modal = document.getElementById('task-modal');
    if (!modal) return;

    document.getElementById('task-form').reset();
    const titleEl = document.getElementById('modal-title');
    const idInput = document.getElementById('task-id-input');
    const idDisplay = document.getElementById('task-id-display');
    const qrWrapper = document.getElementById('qr-code-wrapper');
    const qrImg = document.getElementById('qr-code-img');
    const hiddenId = document.getElementById('task-id-hidden');
    
    if (taskId) {
        // --- MODO EDIÇÃO ---
        const task = currentTasks.find(t => t.id === taskId);
        if (!task) return;

        titleEl.textContent = 'Editar Ordem de Serviço';
        hiddenId.value = taskId;
        
        // Mostrar OS-ID como texto, esconder input
        idInput.classList.add('hidden');
        idDisplay.textContent = task.idOS;
        idDisplay.classList.remove('hidden');
        
        document.getElementById('task-text-input').value = task.title;
        document.getElementById('task-owner-input').value = task.owner || '';
        document.querySelector(`input[name="priority"][value="${task.priority}"]`).checked = true;

        // Gerar e mostrar QR Code
        // Usando um serviço de API de QR Code
        try {
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(task.idOS)}`;
            qrImg.src = qrUrl;
            qrWrapper.classList.remove('hidden');
        } catch (e) {
            console.warn("Falha ao gerar QR Code:", e);
            qrWrapper.classList.add('hidden');
        }
        
    } else {
        // --- MODO CRIAÇÃO ---
        titleEl.textContent = 'Nova Ordem de Serviço';
        hiddenId.value = '';
        
        // Mostrar input, esconder texto
        idInput.classList.remove('hidden');
        idInput.value = ''; // Limpar
        idDisplay.classList.add('hidden');
        
        // Esconder QR Code
        qrWrapper.classList.add('hidden');
        qrImg.src = 'https://placehold.co/150x150/eee/ccc?text=QR';
    }
    
    modal.classList.remove('hidden');
}

function closeTaskModal() {
    const modal = document.getElementById('task-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// ATUALIZADO: Lida com "owner" e diferencia criação/edição
async function saveTask(e) {
    e.preventDefault();

    if (!currentUser) {
        showToast('Você não está autenticado', 'error');
        return;
    }

    console.log('➜ saveTask currentUser:', currentUser ? { uid: currentUser.uid, email: currentUser.email } : null);

    const taskId = document.getElementById('task-id-hidden').value; // ID do Firebase (se editando)
    const title = document.getElementById('task-text-input').value;
    const owner = document.getElementById('task-owner-input').value; // NOVO
    
    let idOS;
    if (taskId) {
        idOS = document.getElementById('task-id-display').textContent; // Modo edição
    } else {
        idOS = document.getElementById('task-id-input').value || 'OS-' + Date.now(); // Modo criação
    }
    
    const priority = document.querySelector('input[name="priority"]:checked')?.value || 'medium';

    if (!title.trim()) {
        showToast('Descrição é obrigatória', 'error');
        return;
    }

    const taskData = {
        title: title.trim(),
        idOS: idOS,
        priority: priority,
        owner: owner.trim(), // NOVO
        // column: 'col-restaurar', // Definido abaixo se for novo
        userId: currentUser.uid,
        // createdAt: taskId ? undefined : Date.now(), // Definido abaixo
        updatedAt: Date.now()
    };

    // Se for nova, definir coluna e data de criação
    if (!taskId) {
        taskData.column = 'col-restaurar';
        taskData.createdAt = Date.now();
    }
    
    try {
        if (taskId) {
            // Edição
            await db.ref(`tasks/${taskId}`).update(taskData);
            logActivity('update', { idOS: taskData.idOS, title: taskData.title, owner: taskData.owner }); // NOVO: Log
            console.log('✅ Tarefa atualizada:', taskId);
        } else {
            // Criação
            console.log('➜ Enviando taskData para Realtime DB:', taskData);
            const ref = await db.ref('tasks').push(taskData);
            logActivity('create', { idOS: taskData.idOS, title: taskData.title, owner: taskData.owner }); // NOVO: Log
            console.log('✅ Tarefa criada:', ref.key);
        }
        showToast('Tarefa salva com sucesso!', 'success');
        closeTaskModal();
        // loadTasks() não é mais necessário, o listener 'on' vai disparar
    } catch (error) {
        console.error('❌ Erro ao salvar tarefa:', error.code || error, error.message || '');
        // Tratar permission-denied explicitamente
        const code = (error && (error.code || error.codeName)) || '';
        if (code.toString().toLowerCase().includes('permission')) {
            showToast('Permissão negada: verifique as regras do Realtime Database e se você está autenticado.', 'error');
            console.warn('Sugestão: abra o Console do Firebase → Realtime Database → Rules e confirme que `tasks` permite .write quando auth != null.');
        } else if (code === 'auth/no-current-user' || !currentUser) {
            showToast('Você não está autenticado. Faça login para adicionar uma OS.', 'error');
            setTimeout(() => window.location.href = 'login.html', 700);
        } else {
            showToast('Erro ao salvar tarefa: ' + (error.message || ''), 'error');
        }
    }
}

// REMOVIDO: editTask (agora faz parte de openTaskModal)
// function editTask(taskId) { ... }

// ============= FILTROS =============

// ATUALIZADO: Esta função agora apenas chama renderBoard
function filterTasks() {
    console.log('➜ Filtrando...');
    renderBoard();
}

// ============= SORTABLE (Arrastar/Soltar) =============
function setupSortable() {
    const columnIds = ['col-restaurar', 'col-diagnostico', 'col-restauracao', 'col-teste', 'col-pronto'];
    columnIds.forEach(colId => {
        const col = document.getElementById(colId);
        if (!col) return;

        // evita inicializar duas vezes
        if (col._sortableInitialized) return;

        // cria instancia Sortable
        /* global Sortable */
        new Sortable(col, {
            group: 'kanban',
            animation: 150,
            draggable: '.p-3',
            onEnd: async (evt) => {
                const item = evt.item;
                const taskId = item.dataset.taskId;
                const from = evt.from;
                const to = evt.to;
                const oldIndex = evt.oldIndex;
                const newIndex = evt.newIndex;

                const newColumn = to.dataset.columnId || to.id;
                const oldColumn = from.dataset.columnId || from.id;

                if (!taskId) return;

                console.log('➜ Move detectado:', { taskId, from: oldColumn, to: newColumn, oldIndex, newIndex });

                // atualização otimista em memória
                const task = currentTasks.find(t => t.id === taskId);
                const prevColumn = task ? task.column : oldColumn;
                if (task) task.column = newColumn;

                // ATUALIZADO: Log e atualização agora ocorrem no modal de comentário
                // Abrir modal de comentário para capturar descrição da etapa
                await openStatusCommentModal(taskId, newColumn, prevColumn, item, from, oldIndex);
            }
        });

        col._sortableInitialized = true;
    });
}

// ============= COMENTÁRIOS DE STATUS =============

function openStatusCommentModal(taskId, newColumn, oldColumn, domItem, fromCol, oldIndex) {
    return new Promise((resolve) => {
        const modal = document.getElementById('status-comment-modal');
        if (!modal) {
            console.error('❌ Modal de comentário não encontrado');
            resolve();
            return;
        }

        const commentInput = document.getElementById('status-comment-input');
        const saveBtn = document.getElementById('save-status-comment-btn');
        const cancelBtn = document.getElementById('cancel-status-comment-btn');

        if (!commentInput || !saveBtn || !cancelBtn) {
            console.error('❌ Elementos do modal não encontrados');
            resolve();
            return;
        }

        // Limpar input e abrir modal
        commentInput.value = '';
        commentInput.focus();
        modal.classList.remove('hidden');

        // Handler para salvar
        const onSave = async () => {
            const comment = commentInput.value.trim();
            modal.classList.add('hidden');
            removeListeners();

            try {
                // Salvar comentário + atualizar coluna
                const updateData = {
                    column: newColumn,
                    updatedAt: Date.now(),
                    lastStatus: comment || '(sem descrição)',
                    lastStatusBy: currentUser ? currentUser.email : 'anônimo',
                    lastStatusAt: Date.now()
                };

                // Se houver histórico de comentários, manter array
                const task = currentTasks.find(t => t.id === taskId);
                if (task && task.statusHistory && Array.isArray(task.statusHistory)) {
                    updateData.statusHistory = [
                        ...task.statusHistory,
                        {
                            column: newColumn,
                            comment: comment || '(sem descrição)',
                            by: currentUser ? currentUser.email : 'anônimo',
                            at: Date.now()
                        }
                    ];
                } else {
                    updateData.statusHistory = [{
                        column: newColumn,
                        comment: comment || '(sem descrição)',
                        by: currentUser ? currentUser.email : 'anônimo',
                        at: Date.now()
                    }];
                }

                await db.ref(`tasks/${taskId}`).update(updateData);
                
                // NOVO: Log de atividade
                if (task) {
                    logActivity('move', {
                        idOS: task.idOS,
                        title: task.title,
                        from: getColumnLabel(oldColumn),
                        to: getColumnLabel(newColumn),
                        comment: comment || '(sem descrição)'
                    });
                }
                
                showToast(`OS movida para ${getColumnLabel(newColumn)}. ${comment ? 'Comentário: ' + comment : ''}`, 'success');
                updateCounters(currentTasks.filter(t => document.getElementById(t.column))); // Atualiza contadores com base no filtro atual
                resolve();
            } catch (error) {
                console.error('❌ Erro ao atualizar status:', error);

                // Reverter DOM
                if (fromCol) {
                    if (oldIndex >= fromCol.children.length) {
                        fromCol.appendChild(domItem);
                    } else {
                        fromCol.insertBefore(domItem, fromCol.children[oldIndex]);
                    }
                }

                // Reverter memória
                const task = currentTasks.find(t => t.id === taskId);
                if (task) task.column = oldColumn;

                // ATUALIZADO: Atualiza contadores após reverter
                updateCounters(currentTasks.filter(t => document.getElementById(t.column)));

                const code = (error && (error.code || '')).toString().toLowerCase();
                if (code.includes('permission')) {
                    showToast('Permissão negada: não foi possível atualizar. Verifique regras do Realtime DB.', 'error');
                } else if (code.includes('auth')) {
                    showToast('Autenticação necessária. Faça login.', 'error');
                } else {
                    showToast('Erro ao atualizar status: ' + (error.message || ''), 'error');
                }
                resolve();
            }
        };

        const onCancel = () => {
            modal.classList.add('hidden');
            removeListeners();

            // Reverter DOM
            if (fromCol) {
                if (oldIndex >= fromCol.children.length) {
                    fromCol.appendChild(domItem);
                } else {
                    fromCol.insertBefore(domItem, fromCol.children[oldIndex]);
                }
            }

            // Reverter memória
            const task = currentTasks.find(t => t.id === taskId);
            if (task) task.column = oldColumn;

            // ATUALIZADO: Atualiza contadores após reverter
            updateCounters(currentTasks.filter(t => document.getElementById(t.column)));
            showToast('Movimento cancelado.', 'error');
            resolve();
        };

        const onKeyDown = (e) => {
            if (e.key === 'Enter' && e.ctrlKey) onSave();
            if (e.key === 'Escape') onCancel();
        };

        const removeListeners = () => {
            saveBtn.removeEventListener('click', onSave);
            cancelBtn.removeEventListener('click', onCancel);
            commentInput.removeEventListener('keydown', onKeyDown);
        };

        saveBtn.addEventListener('click', onSave);
        cancelBtn.addEventListener('click', onCancel);
        commentInput.addEventListener('keydown', onKeyDown);
    });
}

function getColumnLabel(colId) {
    const labels = {
        'col-restaurar': 'A Restaurar',
        'col-diagnostico': 'Em Diagnóstico',
        'col-restauracao': 'Em Restauração',
        'col-teste': 'Qualidade/Teste',
        'col-pronto': 'Pronto'
    };
    return labels[colId] || colId;
}

// ============= AUTENTICAÇÃO =============

// CORRIGIDO: Removido código duplicado/errado
function logout() {
    if (!confirm('Deseja sair do sistema?')) return;

    auth.signOut().then(() => {
        console.log('✅ Logout realizado');
        window.location.href = 'login.html';
    }).catch(error => {
        console.error('❌ Erro ao fazer logout:', error);
        showToast('Erro ao fazer logout', 'error');
    });
}

// ============= NOTIFICAÇÕES =============

// CORRIGIDO: Erro de sintaxe
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    const colors = type === 'success' ? 'bg-green-600' : 'bg-red-600'; // CORRIGIDO
    const icon = type === 'success' ? '✓' : '✕';

    toast.className = `toast ${colors} text-white px-4 py-3 rounded shadow-lg flex items-center gap-3 min-w-[300px] mb-2 font-medium text-sm`;
    toast.innerHTML = `
        <span class="bg-white bg-opacity-20 rounded-full w-6 h-6 flex items-center justify-center font-bold text-xs">${icon}</span>
        <span>${message}</span>
    `;

    const container = document.getElementById('toast-container');
    if (container) {
        container.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('show'));
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// ============= NOVAS FUNÇÕES (LOGS, DELETE, CSV) =============

// NOVO: Modal de Exclusão
function openDeleteModal(taskId) {
    const task = currentTasks.find(t => t.id === taskId);
    if (!task) return;
    taskToDeleteId = taskId;
    document.getElementById('delete-os-id').textContent = `${task.idOS}: ${task.title}`;
    document.getElementById('delete-modal').classList.remove('hidden');
}

function closeDeleteModal() {
    taskToDeleteId = null;
    document.getElementById('delete-modal').classList.add('hidden');
}

async function confirmDelete() {
    if (!taskToDeleteId || !currentUser) return;
    const taskId = taskToDeleteId;
    const task = currentTasks.find(t => t.id === taskId);
    
    try {
        await db.ref(`tasks/${taskId}`).remove();
        
        if (task) {
            logActivity('delete', { idOS: task.idOS, title: task.title });
        }
        
        showToast('OS excluída com sucesso', 'success');
        closeDeleteModal();
        // loadTasks() será disparado pelo 'on' listener
    } catch (error) {
        console.error('❌ Erro ao excluir OS:', error);
        showToast('Erro ao excluir: ' + error.message, 'error');
        closeDeleteModal();
    }
}

// NOVO: Logs de Atividade
async function logActivity(action, details) {
    if (!currentUser) return;
    const logEntry = {
        action: action, // 'create', 'update', 'move', 'delete', 'create-csv'
        details: details, // { idOS, title, from, to, comment, owner }
        userEmail: currentUser.email,
        timestamp: firebase.database.ServerValue.TIMESTAMP // Usa hora do servidor
    };
    try {
        await db.ref('logs').push(logEntry);
    } catch (error) {
        console.error('❌ Erro ao salvar log:', error);
        // Não mostrar toast para erro de log, é uma tarefa de fundo
    }
}

function openLogsModal() {
    document.getElementById('logs-modal').classList.remove('hidden');
    loadLogs();
}

async function loadLogs() {
    const logsTableBody = document.getElementById('logs-table-body');
    logsTableBody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-gray-500">Carregando logs...</td></tr>';

    try {
        // Pega os 100 logs mais recentes
        const snapshot = await db.ref('logs').orderByChild('timestamp').limitToLast(100).once('value');
        const logs = [];
        if (snapshot.exists()) {
            snapshot.forEach(child => {
                logs.push({ id: child.key, ...child.val() });
            });
            logs.reverse(); // Mostra os mais novos primeiro
        }

        if (logs.length === 0) {
            logsTableBody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-gray-500">Nenhum log encontrado.</td></tr>';
            return;
        }

        logsTableBody.innerHTML = logs.map(log => `
            <tr class="hover:bg-gray-50">
                <td class="px-4 py-2 text-xs text-gray-500 whitespace-nowGrap">${new Date(log.timestamp).toLocaleString('pt-BR')}</td>
                <td class="px-4 py-2 text-xs font-medium text-gray-700 truncate" title="${log.userEmail}">${log.userEmail}</td>
                <td class="px-4 py-2 text-xs font-bold ${
                    log.action.startsWith('create') ? 'text-green-600' :
                    log.action === 'update' ? 'text-blue-600' :
                    log.action === 'move' ? 'text-purple-600' :
                    log.action === 'delete' ? 'text-red-600' : 'text-gray-600'
                }">${log.action.toUpperCase()}</td>
                <td class="px-4 py-2 text-xs text-gray-600">${formatLogDetails(log)}</td>
            </tr>
        `).join('');

    } catch (error) {
        console.error('❌ Erro ao carregar logs:', error);
        logsTableBody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-red-500">Erro ao carregar logs.</td></tr>';
    }
}

function formatLogDetails(log) {
    const details = log.details;
    if (!details) return 'N/A';
    try {
        switch(log.action) {
            case 'create':
            case 'update':
            case 'create-csv':
                return `[${details.idOS}] ${details.title} (Resp: ${details.owner || 'N/A'})`;
            case 'move':
                return `[${details.idOS}] de "${details.from}" p/ "${details.to}" (${details.comment})`;
            case 'delete':
                return `[${details.idOS}] ${details.title}`;
            default:
                return JSON.stringify(details);
        }
    } catch(e) {
        return "Erro ao formatar detalhes do log";
    }
}

// NOVO: Importação de CSV
function handleCsvUpload(event) {
    const file = event.target.files[0];
    if (!file || !currentUser) return;

    showToast('Processando arquivo CSV...', 'success');

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: async (results) => {
            const tasks = results.data;
            if (!tasks || tasks.length === 0) {
                showToast('Nenhuma linha válida encontrada no CSV', 'error');
                event.target.value = null; // Limpa o input
                return;
            }

            const updates = {};
            let successCount = 0;
            const logPromises = [];

            tasks.forEach((task, index) => {
                // Validar campos obrigatórios (title)
                if (task.title && task.title.trim()) {
                    const newKey = db.ref('tasks').push().key;
                    const newTask = {
                        idOS: task.idOS || 'OS-' + (Date.now() + index),
                        title: task.title.trim(),
                        priority: ['high', 'medium', 'low'].includes(task.priority) ? task.priority : 'medium',
                        owner: task.owner ? task.owner.trim() : 'N/A',
                        column: 'col-restaurar',
                        userId: currentUser.uid,
                        createdAt: Date.now(),
                        updatedAt: Date.now()
                    };
                    updates[`/tasks/${newKey}`] = newTask;
                    
                    // Preparar log (não aguardar)
                    logPromises.push(logActivity('create-csv', { idOS: newTask.idOS, title: newTask.title, owner: newTask.owner }));
                    
                    successCount++;
                }
            });

            if (successCount === 0) {
                showToast('Nenhuma tarefa válida no CSV. Verifique a coluna "title".', 'error');
                event.target.value = null; // Limpa o input
                return;
            }

            try {
                await db.ref().update(updates); // Envio em lote
                await Promise.all(logPromises); // Aguardar logs
                showToast(`${successCount} OS importadas com sucesso!`, 'success');
                // loadTasks() será disparado pelo listener 'on'
            } catch (error) {
                console.error('❌ Erro ao importar CSV em lote:', error);
                showToast('Erro ao salvar tarefas do CSV: ' + error.message, 'error');
            }
            
            // Limpar o input para permitir re-upload do mesmo arquivo
            event.target.value = null;
        },
        error: (err) => {
            console.error('❌ Erro ao parsear CSV:', err);
            showToast('Erro ao ler arquivo CSV: ' + err.message, 'error');
            event.target.value = null;
        }
    });
}


console.log('✅ app.js carregado');