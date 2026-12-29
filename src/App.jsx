import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { useStudyStore } from './store/useStudyStore';
import {
  exportStudyNotesMarkdown,
  exportStandaloneWorkbenchHtml
} from './utils/exporter';
import TopHeader from './components/layout/TopHeader';
import DocLibraryModal from './components/layout/DocLibraryModal';
import DashboardView from './components/workbench/DashboardView';
import ChaptersView from './components/workbench/ChaptersView';
import KeynotesView from './components/workbench/KeynotesView';
import PracticeView from './components/workbench/PracticeView';
import HydroSimulatorsView from './components/workbench/HydroSimulatorsView';
import CurveFitterView from './components/workbench/CurveFitterView';
import MockExamView from './components/exam/MockExamView';
import WrongBookView from './components/wrongbook/WrongBookView';
import TutorDrawer from './components/tutor/TutorDrawer';
import UploadDocModal from './components/modals/UploadDocModal';
import AiHubModal from './components/modals/AiHubModal';
import FormulaPackModal from './components/modals/FormulaPackModal';
import WorkbenchSearchModal from './components/modals/WorkbenchSearchModal';
import Toast from './components/common/Toast';

export default function App() {
  const [toast, setToast] = useState(null);
  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const store = useStudyStore(showToast);

  // 工作台主视图：dashboard | chapters | keynotes | practice | exam | fitter | sim | wrongbook
  const [rawActiveView, setActiveView] = useState('dashboard');
  const [activeChapNum, setActiveChapNum] = useState(1);
  const [incomingFitterFormula, setIncomingFitterFormula] = useState(null);

  // 切换到非水文文档时，自动回退到“总览”视图，防止停留在已隐藏的工作台
  const simAvailable = Boolean(store.activeDoc?.hasHydroSimulators || store.activeDoc?.isDemo);
  const activeView = rawActiveView === 'sim' && !simAvailable ? 'dashboard' : rawActiveView;

  // 专项练习筛选状态
  const [practiceFilterChap, setPracticeFilterChap] = useState('all');
  const [practiceFilterType, setPracticeFilterType] = useState('all');
  const [practiceFilterStatus, setPracticeFilterStatus] = useState('all');

  // 弹窗与导师抽屉状态
  const [tutorOpen, setTutorOpen] = useState(false);
  const [pendingTutorPrompt, setPendingTutorPrompt] = useState('');
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showFormulaPackModal, setShowFormulaPackModal] = useState(false);
  const [aiHubOpen, setAiHubOpen] = useState(false);
  const [aiHubTab, setAiHubTab] = useState('connect');

  // 全局快捷键 Ctrl+K / Cmd+K 唤起定向搜索、Esc 关闭顶层弹窗，以及任意页面 Ctrl+V 粘贴文件/截图自动唤起解析
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
        return;
      }
      if (e.key === 'Escape' && !e.isComposing) {
        if (showSearchModal) setShowSearchModal(false);
        else if (showFormulaPackModal) setShowFormulaPackModal(false);
        else if (aiHubOpen) setAiHubOpen(false);
        else if (showLibraryModal) setShowLibraryModal(false);
        else if (showUploadModal) setShowUploadModal(false);
        else if (tutorOpen) setTutorOpen(false);
      }
    };

    const onWindowPaste = (e) => {
      if (showUploadModal) return; // 弹窗打开时由 UploadDocModal 自身接管粘贴
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
      const cb = e.clipboardData;
      if (!cb) return;

      const files = [];
      if (cb.items?.length) {
        for (const item of Array.from(cb.items)) {
          if (item.kind === 'file') {
            const raw = item.getAsFile();
            if (raw) {
              const isGenericImg = /^image\.(png|jpe?g|webp|bmp)$/i.test(raw.name || '');
              if (isGenericImg || !raw.name) {
                const ext = (raw.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
                const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
                files.push(new File([raw], `剪贴板截图_${stamp}.${ext}`, { type: raw.type }));
              } else {
                files.push(raw);
              }
            }
          }
        }
      } else if (cb.files?.length) {
        files.push(...Array.from(cb.files));
      }

      if (files.length > 0) {
        e.preventDefault();
        setShowUploadModal(true);
        store.ingestUploadFiles(files);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onWindowPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onWindowPaste);
    };
  }, [
    showUploadModal,
    showSearchModal,
    showFormulaPackModal,
    aiHubOpen,
    showLibraryModal,
    tutorOpen,
    store
  ]);

  const currentDetail = store.selectedNodeId
    ? store.detailsMap[store.selectedNodeId] || null
    : null;
  const currentChatMessages = store.selectedNodeId
    ? store.tutorChatsMap[store.selectedNodeId] || []
    : [];

  const currentEvidence = useMemo(
    () => store.getRelevantChunksForNode(store.currentNodeMeta),
    [store]
  );

  const currentNodeWrongItems = useMemo(
    () =>
      store.wrongItems.filter(
        (w) => w.nodeId === store.selectedNodeId && w.status !== 'mastered'
      ),
    [store.wrongItems, store.selectedNodeId]
  );

  const handleOpenAiHub = useCallback((initialTab = 'connect') => {
    setAiHubTab(initialTab);
    setAiHubOpen(true);
  }, []);

  const handleGoToChapter = useCallback((chapNum) => {
    setActiveChapNum(chapNum);
    setActiveView('chapters');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoToPracticeModule = useCallback((chapNum) => {
    setPracticeFilterChap(chapNum);
    setPracticeFilterStatus('all');
    setActiveView('practice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoToWrongPractice = useCallback(() => {
    setPracticeFilterChap('all');
    setPracticeFilterType('all');
    setPracticeFilterStatus('wrong');
    setActiveView('practice');
  }, []);

  const handleJumpToSection = useCallback(
    (chapNum, nodeId) => {
      if (chapNum) setActiveChapNum(Number(chapNum));
      if (nodeId) store.setSelectedNodeId(nodeId);
      setActiveView('chapters');
      setTimeout(() => {
        const el = document.getElementById(`sec-${nodeId}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    },
    [store]
  );

  const handleJumpToNodeById = useCallback(
    (nodeId) => {
      const target = store.allNodes.find((n) => n.nodeId === nodeId);
      handleJumpToSection(target?.chapNum || 1, nodeId);
    },
    [handleJumpToSection, store.allNodes]
  );

  const handleOpenTutorForNode = useCallback(
    (nodeMeta) => {
      store.setSelectedNodeId(nodeMeta.nodeId);
      setTutorOpen(true);
    },
    [store]
  );

  const handleExportHtmlWorkbench = useCallback(() => {
    if (!store.activeDoc?.outline) return;
    exportStandaloneWorkbenchHtml({
      doc: store.activeDoc,
      detailsMap: store.detailsMap,
      progressMap: store.progressMap
    });
    showToast('已导出独立单文件 HTML 期末复习工作台！可直接发给同学使用', 'success');
  }, [showToast, store.activeDoc, store.detailsMap, store.progressMap]);

  const handleExportNotesMd = useCallback(() => {
    if (!store.activeDoc?.outline) return;
    exportStudyNotesMarkdown({
      doc: store.activeDoc,
      outline: store.activeDoc.outline,
      detailsMap: store.detailsMap,
      progressMap: store.progressMap
    });
    showToast('已导出完整六维精讲与五题型 Markdown 讲义', 'success');
  }, [showToast, store.activeDoc, store.detailsMap, store.progressMap]);

  if (store.initializing) {
    return (
      <div className="min-h-screen bg-[#f4f7fa] flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-8 h-8 animate-spin text-[#1b4965]" />
        <p className="text-sm font-semibold">正在初始化期末复习工作台...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7fa] text-slate-800 flex flex-col">
      <TopHeader
        activeDoc={store.activeDoc}
        docCount={store.docStats.length}
        activeView={activeView === 'wrongbook' ? 'practice' : activeView}
        onChangeView={(v) => {
          setIncomingFitterFormula(null);
          setActiveView(v);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        unresolvedWrongCount={store.unresolvedWrongCount}
        apiConfig={store.apiConfig}
        aiTaskProgress={store.aiTaskProgress}
        backgroundParseTask={store.backgroundParseTask}
        onOpenBackgroundDoc={async (docId) => {
          await store.loadDocument(docId);
          store.dismissBackgroundParseTask();
          setActiveChapNum(1);
          setPracticeFilterChap('all');
          setActiveView('dashboard');
        }}
        onDismissBackgroundTask={store.dismissBackgroundParseTask}
        onOpenLibrary={() => setShowLibraryModal(true)}
        onOpenSearch={() => setShowSearchModal(true)}
        onOpenUpload={() => setShowUploadModal(true)}
        onOpenFormulaPack={() => setShowFormulaPackModal(true)}
        onExportHtmlWorkbench={handleExportHtmlWorkbench}
        onExportNotesMd={handleExportNotesMd}
        onOpenAiHub={handleOpenAiHub}
      />

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 pb-12">
        {activeView === 'dashboard' && (
          <DashboardView
            activeDoc={store.activeDoc}
            docStats={store.docStats}
            progressMap={store.progressMap}
            masteredCount={store.masteredCount}
            totalNodesCount={store.totalNodesCount}
            progressPercent={store.progressPercent}
            practiceStats={store.practiceStats}
            wrongItemsCount={store.wrongItems.filter((w) => w.status !== 'mastered').length}
            apiConfig={store.apiConfig}
            aiTaskProgress={store.aiTaskProgress}
            onSelectDoc={(docId) => {
              store.loadDocument(docId);
              setActiveChapNum(1);
            }}
            onChangeDiscipline={(disc) => {
              store.changeDocumentDiscipline(disc);
              setActiveChapNum(1);
            }}
            onReanalyzeDoc={async () => {
              await store.runLocalDeepRefresh({ updateKeynotes: true, updatePractice: true });
              setActiveChapNum(1);
              showToast('已使用新版结构识别与防乱码引擎重新拆解全书章节与配套题库！', 'success');
            }}
            onOpenAiHub={handleOpenAiHub}
            onStopAiTask={store.stopAiOptimization}
            onOpenUpload={() => setShowUploadModal(true)}
            onOpenSearch={() => setShowSearchModal(true)}
            onGoToChapter={handleGoToChapter}
            onGoToKeynotes={() => {
              setActiveView('keynotes');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToPractice={() => {
              setPracticeFilterChap('all');
              setPracticeFilterType('all');
              setPracticeFilterStatus('all');
              setActiveView('practice');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToFitter={() => {
              setActiveView('fitter');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToPracticeModule={handleGoToPracticeModule}
            onGoToWrongPractice={handleGoToWrongPractice}
            onResetWrongPractice={store.resetWrongPracticeAnswers}
            onOpenWrongBook={() => setActiveView('wrongbook')}
          />
        )}

        {activeView === 'chapters' && (
          <ChaptersView
            activeDoc={store.activeDoc}
            activeChapNum={activeChapNum}
            onSelectChapNum={setActiveChapNum}
            onChangeDiscipline={(disc) => {
              store.changeDocumentDiscipline(disc);
              setActiveChapNum(1);
            }}
            detailsMap={store.detailsMap}
            progressMap={store.progressMap}
            loadingNodeId={store.loadingNodeId}
            aiTaskProgress={store.aiTaskProgress}
            apiConfig={store.apiConfig}
            getRelevantChunksForNode={store.getRelevantChunksForNode}
            onToggleMastered={(nodeId) =>
              store.updateNodeProgress(nodeId, (cur) => ({
                ...cur,
                mastered: !cur.mastered
              }))
            }
            onPolishSingleNode={store.polishSingleNodeWithAI}
            onPolishChapter={store.polishChapterNodesWithAI}
            onOpenTutorForNode={handleOpenTutorForNode}
            onGoToPracticeModule={handleGoToPracticeModule}
            onSendFormulaToFitter={(payload) => {
              setIncomingFitterFormula({ ...payload, nonce: Date.now() });
              setActiveView('fitter');
              window.scrollTo({ top: 0, behavior: 'smooth' });
              showToast('已将章节科学公式带入拟合绘图台，可直接粘贴实验数据自动拟合！', 'success');
            }}
            showToast={showToast}
          />
        )}

        {activeView === 'keynotes' && (
          <KeynotesView
            activeDoc={store.activeDoc}
            apiConfig={store.apiConfig}
            aiTaskProgress={store.aiTaskProgress}
            onRegenerateKeynotes={store.regenerateKeynotesWithAI}
            onGoToPracticeModule={handleGoToPracticeModule}
          />
        )}

        {activeView === 'practice' && (
          <PracticeView
            activeDoc={store.activeDoc}
            filterChap={practiceFilterChap}
            onChangeFilterChap={setPracticeFilterChap}
            filterType={practiceFilterType}
            onChangeFilterType={setPracticeFilterType}
            filterStatus={practiceFilterStatus}
            onChangeFilterStatus={setPracticeFilterStatus}
            detailsMap={store.detailsMap}
            apiConfig={store.apiConfig}
            aiTaskProgress={store.aiTaskProgress}
            wrongItemsCount={store.wrongItems.filter((w) => w.status !== 'mastered').length}
            onUpdateAnswer={store.updatePracticeAnswer}
            onRecordWrongItem={store.upsertWrongItem}
            onRegenerateModulePractice={store.regenerateModulePracticeWithAI}
            onJumpToSection={handleJumpToSection}
            onOpenWrongBook={() => setActiveView('wrongbook')}
            showToast={showToast}
          />
        )}

        {activeView === 'exam' && (
          <MockExamView
            activeDoc={store.activeDoc}
            detailsMap={store.detailsMap}
            progressMap={store.progressMap}
            wrongItems={store.wrongItems}
            exams={store.exams}
            apiConfig={store.apiConfig}
            onSaveExam={store.saveExamRecord}
            onDeleteExam={store.removeExamRecord}
            onRecordWrongItem={store.upsertWrongItem}
            onJumpToNode={handleJumpToNodeById}
            showToast={showToast}
          />
        )}

        {activeView === 'fitter' && (
          <CurveFitterView
            key={incomingFitterFormula?.nonce || 'default'}
            activeDoc={store.activeDoc}
            detailsMap={store.detailsMap}
            incomingFormula={incomingFitterFormula}
            showToast={showToast}
          />
        )}

        {activeView === 'sim' && (
          <HydroSimulatorsView activeDiscipline={store.activeDoc?.discipline} />
        )}

        {activeView === 'wrongbook' && (
          <WrongBookView
            activeDoc={store.activeDoc}
            wrongItems={store.wrongItems}
            detailsMap={store.detailsMap}
            apiConfig={store.apiConfig}
            onUpdateItem={store.updateWrongItem}
            onDeleteItem={store.removeWrongItem}
            onJumpToNode={handleJumpToNodeById}
            onGoToExam={() => setActiveView('exam')}
            showToast={showToast}
          />
        )}
      </main>

      {/* 上下文感知的流式随堂导师 */}
      <TutorDrawer
        open={tutorOpen}
        activeDoc={store.activeDoc}
        nodeMeta={store.currentNodeMeta}
        detail={currentDetail}
        sourceChunks={currentEvidence.chunks}
        nodeWrongItems={currentNodeWrongItems}
        messages={currentChatMessages}
        pendingPrompt={pendingTutorPrompt}
        apiConfig={store.apiConfig}
        onClearPendingPrompt={() => setPendingTutorPrompt('')}
        onSaveMessages={store.saveTutorMessages}
        onClose={() => setTutorOpen(false)}
        showToast={showToast}
      />

      {/* 已生成工作台定向搜索与 AI 深度解析追问中心 */}
      <WorkbenchSearchModal
        open={showSearchModal}
        activeDoc={store.activeDoc}
        detailsMap={store.detailsMap}
        apiConfig={store.apiConfig}
        onJumpToSection={handleJumpToSection}
        onJumpToPractice={(chap, qType) => {
          setPracticeFilterChap(chap || 'all');
          setPracticeFilterType(qType || 'all');
          setPracticeFilterStatus('all');
          setActiveView('practice');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAiConnect={() => {
          setShowSearchModal(false);
          handleOpenAiHub('connect');
        }}
        onClose={() => setShowSearchModal(false)}
        showToast={showToast}
      />

      {/* 本地多课程工作台管理弹窗 */}
      {showLibraryModal && (
        <DocLibraryModal
          docStats={store.docStats}
          activeDocId={store.activeDoc?.id}
          onSelectDoc={async (id) => {
            await store.loadDocument(id);
            setActiveChapNum(1);
            setPracticeFilterChap('all');
            setActiveView('dashboard');
          }}
          onDeleteDoc={store.deleteDocumentById}
          onRestoreDemo={store.restoreDemoDocument}
          onOpenUpload={() => setShowUploadModal(true)}
          onClose={() => setShowLibraryModal(false)}
        />
      )}

      {/* 上传整本教材 / 多份讲义 / 剪贴板粘贴构建工作台弹窗 */}
      {showUploadModal && (
        <UploadDocModal
          apiConfig={store.apiConfig}
          uploadDraftFiles={store.uploadDraftFiles}
          setUploadDraftFiles={store.setUploadDraftFiles}
          backgroundParseTask={store.backgroundParseTask}
          onIngestFiles={store.ingestUploadFiles}
          onRunOcrOnFile={store.runOcrOnUploadDraftFile}
          onScheduleAutoBuild={store.scheduleAutoBuildAfterRead}
          isParsingOutline={store.isParsingOutline}
          parseStatusText={store.parseStatusText}
          onSubmitText={async (text, name, opts) => {
            const ok = await store.createDocumentFromText(text, name, opts);
            if (ok && !opts?.runInBackground) {
              setActiveChapNum(1);
              setPracticeFilterChap('all');
              setActiveView('dashboard');
            }
            return ok;
          }}
          onSubmitBatch={async (docs, opts) => {
            const ok = await store.createDocumentsBatch(docs, opts);
            if (ok && !opts?.runInBackground) {
              setActiveChapNum(1);
              setPracticeFilterChap('all');
              setActiveView('dashboard');
            }
            return ok;
          }}
          onOpenSettings={() => handleOpenAiHub('connect')}
          onClose={() => setShowUploadModal(false)}
          showToast={showToast}
        />
      )}

      {/* 在线 AI 产品连接与工作台优化中心 */}
      {aiHubOpen && (
        <AiHubModal
          initialTab={aiHubTab}
          config={store.apiConfig}
          activeDoc={store.activeDoc}
          aiTaskProgress={store.aiTaskProgress}
          onSaveConfig={store.saveApiConfig}
          onRunOptimization={store.runFullWorkbenchOptimization}
          onStopOptimization={store.stopAiOptimization}
          onClose={() => setAiHubOpen(false)}
          showToast={showToast}
        />
      )}

      {/* 工科科学公式与符号因子防乱码增强包弹窗 */}
      {showFormulaPackModal && (
        <FormulaPackModal
          onClose={() => setShowFormulaPackModal(false)}
          showToast={showToast}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
