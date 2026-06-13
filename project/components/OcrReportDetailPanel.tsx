import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import {
  User,
  Hash,
  Calendar,
  FlaskConical,
  Activity,
  Brain,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Sparkles,
  HeartPulse,
  Stethoscope,
} from 'lucide-react-native';
import type { MedicalReportExtraction } from '@/types/medical';
import {
  abnormalTestCount,
  extractComplicationsModelResult,
  extractPrediabetesModelResult,
  extractShapBlocks,
  flattenClinicalFeatures,
  getProgressionPoints,
  getReportInferenceData,
  type ModelInputRow,
  parsePatientIdentifiers,
  riskBarColor,
  riskLevelColor,
  testLineStatusColor,
} from '@/utils/ocr-report-display';

function StatChip({
  icon: Icon,
  label,
  value,
  tint = '#2563eb',
}: {
  icon: React.ComponentType<{ size?: number; color?: string }>;
  label: string;
  value: string;
  tint?: string;
}) {
  return (
    <View style={[styles.statChip, { borderColor: `${tint}22`, backgroundColor: `${tint}08` }]}>
      <Icon size={14} color={tint} />
      <View style={styles.statChipText}>
        <Text style={styles.statChipLabel}>{label}</Text>
        <Text style={[styles.statChipValue, { color: tint }]}>{value}</Text>
      </View>
    </View>
  );
}

function RiskBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const color = riskBarColor(value);
  return (
    <View style={styles.riskRow}>
      <View style={styles.riskLabelRow}>
        <Text style={styles.riskLabel}>{label}</Text>
        <Text style={[styles.riskValue, { color }]}>{pct}%</Text>
      </View>
      <View style={styles.riskTrack}>
        <View style={[styles.riskFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  accent = '#2563eb',
}: {
  icon: React.ComponentType<{ size?: number; color?: string }>;
  title: string;
  subtitle?: string;
  accent?: string;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={[styles.sectionIconWrap, { backgroundColor: `${accent}14` }]}>
        <Icon size={16} color={accent} />
      </View>
      <View style={styles.sectionHeaderText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

function StatusPill({ flag }: { flag?: string | null }) {
  if (!flag) return <Text style={styles.refMuted}>—</Text>;
  const f = flag.toUpperCase();
  const isHigh = f.includes('CRIT') || f === 'HH' || f === 'LL';
  const isAbnormal = isHigh || f === 'H' || f === 'HIGH' || f === 'L' || f === 'LOW';
  const bg = isHigh ? '#fef2f2' : isAbnormal ? '#fff7ed' : '#f0fdf4';
  const color = isHigh ? '#dc2626' : isAbnormal ? '#ea580c' : '#16a34a';
  return (
    <View style={[styles.statusPill, { backgroundColor: bg }]}>
      <Text style={[styles.statusPillText, { color }]}>{flag}</Text>
    </View>
  );
}

function ModelBadge({ label, status }: { label: string; status?: string }) {
  const isPlaceholder = status === 'placeholder';
  return (
    <View style={styles.modelBadgeRow}>
      <View style={styles.modelBadge}>
        <Text style={styles.modelBadgeText}>{label}</Text>
      </View>
      {status ? (
        <View style={[styles.modelStatusBadge, isPlaceholder && styles.modelStatusPlaceholder]}>
          <Text style={[styles.modelStatusText, isPlaceholder && styles.modelStatusTextMuted]}>
            {isPlaceholder ? 'Demo model' : status.replace(/_/g, ' ')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function InputsTable({ rows, title }: { rows: ModelInputRow[]; title: string }) {
  if (rows.length === 0) return null;
  return (
    <View style={styles.inputsBlock}>
      <Text style={styles.inputsTitle}>{title}</Text>
      {rows.map((row) => (
        <View key={row.label} style={styles.inputsRow}>
          <Text style={styles.inputsLabel}>{row.label}</Text>
          <Text style={styles.inputsValue}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

function IdentifierTile({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ size?: number; color?: string }> }) {
  return (
    <View style={styles.idTile}>
      <Icon size={13} color="#64748b" />
      <Text style={styles.idTileLabel}>{label}</Text>
      <Text style={styles.idTileValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

export function OcrReportDetailPanel({
  report,
  statusLabel,
  statusColor,
  dateLabel,
}: {
  report: MedicalReportExtraction;
  statusLabel: string;
  statusColor: string;
  dateLabel: string;
}) {
  const patient = parsePatientIdentifiers(report);
  const inference = getReportInferenceData(report);
  const predModel = extractPrediabetesModelResult(inference.prediabetes_risk);
  const compModel = extractComplicationsModelResult(inference.complications_risk);
  const shapBlocks = extractShapBlocks(inference.shap_explanation);
  const progression = getProgressionPoints(inference.progression_forecast);
  const clinicalRows = flattenClinicalFeatures(inference.structured_features);
  const abnormalCount = abnormalTestCount(report.test_lines || []);
  const totalTests = report.test_lines?.length ?? 0;
  const pipeline = report.pipeline || [];
  const extractionMode =
    (report.structured_features?.extraction_meta as { data_quality?: string } | undefined)?.data_quality ||
    (pipeline.includes('ocr_lab_fallback')
      ? 'OCR lab mapping'
      : pipeline.includes('medgemma_structured_json')
        ? 'MedGemma JSON'
        : null);
  const predColor = riskLevelColor(predModel?.riskCategory, predModel?.riskProbability);
  const compColor = riskLevelColor(
    compModel?.overallScore != null && compModel.overallScore >= 0.7
      ? 'high'
      : compModel?.overallScore != null && compModel.overallScore >= 0.45
        ? 'moderate'
        : 'low',
    compModel?.overallScore
  );
  const hasPatientInfo = !!(patient.name || patient.accession || patient.mrn || patient.patientId || patient.age || patient.gender);
  const hasModelResults = !!(predModel || compModel);

  return (
    <View style={styles.root}>
      {/* Hero */}
      <View style={[styles.hero, { borderColor: `${statusColor}33` }]}>
        <View style={styles.heroTop}>
          <View style={styles.heroTitleBlock}>
            <View style={styles.heroBadgeRow}>
              <Sparkles size={12} color="#6366f1" />
              <Text style={styles.heroBadge}>Clinical AI report</Text>
            </View>
            <Text style={styles.heroDate}>{dateLabel}</Text>
            {report.reportDate ? (
              <Text style={styles.heroSub}>Specimen / report date · {report.reportDate}</Text>
            ) : null}
          </View>
          <View style={[styles.heroStatus, { backgroundColor: statusColor }]}>
            <Text style={styles.heroStatusText}>{statusLabel.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.statRow}>
          <StatChip icon={FlaskConical} label="Tests" value={String(totalTests)} tint="#2563eb" />
          <StatChip
            icon={abnormalCount > 0 ? AlertTriangle : CheckCircle2}
            label="Flagged"
            value={String(abnormalCount)}
            tint={abnormalCount > 0 ? '#ea580c' : '#16a34a'}
          />
          {report.ocrQualityScore != null ? (
            <StatChip
              icon={Activity}
              label="OCR"
              value={`${Math.round(report.ocrQualityScore)}%`}
              tint="#7c3aed"
            />
          ) : null}
          {predModel?.riskCategory ? (
            <StatChip
              icon={HeartPulse}
              label="Prediabetes"
              value={predModel.riskCategory}
              tint={predColor}
            />
          ) : null}
          {compModel?.overallScore != null ? (
            <StatChip
              icon={Stethoscope}
              label="Complications"
              value={`${Math.round(compModel.overallScore * 100)}%`}
              tint={compColor}
            />
          ) : null}
        </View>
      </View>

      {/* Patient identifiers */}
      {hasPatientInfo ? (
        <View style={styles.card}>
          <SectionHeader icon={User} title="Patient & identifiers" accent="#0284c7" />
          <View style={styles.idGrid}>
            {patient.name ? <IdentifierTile label="Name" value={patient.name} icon={User} /> : null}
            {patient.accession ? <IdentifierTile label="Accession" value={patient.accession} icon={Hash} /> : null}
            {patient.mrn ? <IdentifierTile label="MRN" value={patient.mrn} icon={Hash} /> : null}
            {patient.patientId ? <IdentifierTile label="Patient ID" value={patient.patientId} icon={Hash} /> : null}
            {patient.age ? <IdentifierTile label="Age" value={patient.age} icon={Calendar} /> : null}
            {patient.gender ? <IdentifierTile label="Sex" value={patient.gender} icon={User} /> : null}
          </View>
        </View>
      ) : null}

      {report.facilityName ? (
        <View style={styles.facilityRow}>
          <Building2 size={14} color="#64748b" />
          <Text style={styles.facilityText}>{report.facilityName}</Text>
        </View>
      ) : null}

      {/* Prediabetes prediction model */}
      {predModel ? (
        <View style={styles.card}>
          <SectionHeader
            icon={HeartPulse}
            title="Prediabetes prediction model"
            subtitle="Diabetes risk from mapped clinical features"
            accent="#dc2626"
          />
          <ModelBadge label={predModel.model || 'prediabetes'} status={predModel.status} />
          <View style={[styles.modelResultHero, { borderColor: `${predColor}40`, backgroundColor: `${predColor}0c` }]}>
            <Text style={styles.modelResultLabel}>Model prediction</Text>
            <Text style={[styles.modelResultValue, { color: predColor }]}>
              {(predModel.riskCategory || 'unknown').toUpperCase()}
            </Text>
            {predModel.riskProbability != null ? (
              <>
                <Text style={styles.modelResultSub}>
                  Probability score · {Math.round(predModel.riskProbability * 100)}%
                </Text>
                <RiskBar label="Prediabetes probability" value={predModel.riskProbability} />
              </>
            ) : null}
          </View>
          <View style={styles.modelOutcomeRow}>
            <View style={styles.outcomeTile}>
              <Text style={styles.outcomeLabel}>Risk tier</Text>
              <Text style={[styles.outcomeValue, { color: predColor }]}>
                {predModel.riskCategory || '—'}
              </Text>
            </View>
            <View style={styles.outcomeTile}>
              <Text style={styles.outcomeLabel}>Score</Text>
              <Text style={[styles.outcomeValue, { color: predColor }]}>
                {predModel.riskProbability != null ? `${Math.round(predModel.riskProbability * 100)}%` : '—'}
              </Text>
            </View>
          </View>
          <InputsTable rows={predModel.inputsUsed} title="Features fed to prediabetes model" />
        </View>
      ) : null}

      {/* Complications model */}
      {compModel ? (
        <View style={styles.card}>
          <SectionHeader
            icon={Stethoscope}
            title="Diabetes complications model"
            subtitle="Nephropathy · retinopathy · neuropathy"
            accent="#7c3aed"
          />
          <ModelBadge label={compModel.model || 'complications'} status={compModel.status} />
          {compModel.overallScore != null ? (
            <View style={[styles.modelResultHero, { borderColor: `${compColor}40`, backgroundColor: `${compColor}0c` }]}>
              <Text style={styles.modelResultLabel}>Overall complication risk</Text>
              <Text style={[styles.modelResultValue, { color: compColor }]}>
                {Math.round(compModel.overallScore * 100)}%
              </Text>
              <RiskBar label="Combined complications score" value={compModel.overallScore} />
            </View>
          ) : null}
          {compModel.complications.length > 0 ? (
            <View style={styles.compGrid}>
              {compModel.complications.map((c) => (
                <View key={c.label} style={styles.compTile}>
                  <Text style={styles.compTileLabel}>{c.label}</Text>
                  <Text style={[styles.compTileValue, { color: riskBarColor(c.value) }]}>
                    {Math.round(c.value * 100)}%
                  </Text>
                  <View style={styles.compMiniTrack}>
                    <View
                      style={[
                        styles.compMiniFill,
                        { width: `${Math.round(c.value * 100)}%`, backgroundColor: riskBarColor(c.value) },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <InputsTable rows={compModel.inputsUsed} title="Features fed to complications model" />
        </View>
      ) : null}

      {/* SHAP + progression */}
      {(shapBlocks.length > 0 || progression.length > 0) && (
        <View style={styles.card}>
          <SectionHeader icon={Brain} title="Explainability & forecast" accent="#6366f1" />
          {shapBlocks.map((block) => (
            <View key={block.model} style={styles.shapBlock}>
              <Text style={styles.shapTitle}>Top drivers · {block.model} model</Text>
              {block.topFeatures.map((f) => (
                <View key={f.feature} style={styles.shapRow}>
                  <Text style={styles.shapFeature}>{f.feature}</Text>
                  <Text style={styles.shapValue}>{String(f.value)}</Text>
                </View>
              ))}
            </View>
          ))}
          {progression.length > 0 ? (
            <View style={styles.subSection}>
              <SectionHeader icon={TrendingUp} title="Progression forecast model" accent="#ea580c" />
              <View style={styles.forecastRow}>
                {progression.map((p) => {
                  const h = Math.max(12, Math.round(p.risk * 72));
                  const color = riskBarColor(p.risk);
                  return (
                    <View key={p.months} style={styles.forecastCol}>
                      <View style={styles.forecastBarWrap}>
                        <View style={[styles.forecastBar, { height: h, backgroundColor: color }]} />
                      </View>
                      <Text style={styles.forecastMonths}>{p.months}m</Text>
                      <Text style={[styles.forecastPct, { color }]}>{Math.round(p.risk * 100)}%</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      )}

      {!hasModelResults && inference.inference_status === 'validation_failed' ? (
        <View style={styles.card}>
          <SectionHeader icon={AlertTriangle} title="Models not run" subtitle="Feature validation failed for this report" accent="#ea580c" />
          <Text style={styles.emptyNote}>
            OCR completed but diabetes models need more clinical features (e.g. HbA1c, fasting glucose, age).
          </Text>
        </View>
      ) : null}

      {/* Clinical features */}
      {clinicalRows.length > 0 ? (
        <View style={styles.card}>
          <SectionHeader
            icon={Activity}
            title="Clinical features"
            subtitle={extractionMode ? `Source: ${extractionMode}` : undefined}
            accent="#059669"
          />
          <View style={styles.featureList}>
            {clinicalRows.map((row, idx) => (
              <View key={row.label} style={[styles.featureRow, idx % 2 === 1 && styles.featureRowAlt]}>
                <Text style={styles.featureLabel}>{row.label}</Text>
                <Text style={styles.featureValue}>{row.value}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Lab table */}
      <View style={styles.card}>
        <SectionHeader
          icon={FlaskConical}
          title="Laboratory results"
          subtitle={`${totalTests} tests${abnormalCount ? ` · ${abnormalCount} flagged` : ''}`}
          accent="#2563eb"
        />
        {totalTests > 0 ? (
          <View style={styles.table}>
            <View style={[styles.tableRow, styles.tableHead]}>
              <Text style={[styles.cell, styles.cellName, styles.headText]}>Analyte</Text>
              <Text style={[styles.cell, styles.headText]}>Result</Text>
              <Text style={[styles.cell, styles.cellRef, styles.headText]}>Reference</Text>
              <Text style={[styles.cell, styles.cellFlag, styles.headText]}>Flag</Text>
            </View>
            {(report.test_lines || []).map((line, idx) => {
              const flagged = line.statusFlag && line.statusFlag.toUpperCase() !== 'NORMAL';
              return (
                <View
                  key={line.id}
                  style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt, flagged && styles.tableRowFlagged]}
                >
                  <Text style={[styles.cell, styles.cellName, styles.testName]} numberOfLines={2}>
                    {line.testName}
                  </Text>
                  <Text style={[styles.cell, styles.resultValue, { color: testLineStatusColor(line.statusFlag) }]}>
                    {line.valueText ?? line.valueNumeric ?? '—'}
                    {line.unit ? <Text style={styles.unitText}> {line.unit}</Text> : null}
                  </Text>
                  <Text style={[styles.cell, styles.cellRef, styles.refMuted]} numberOfLines={2}>
                    {line.referenceRangeText ??
                      (line.refLow != null && line.refHigh != null ? `${line.refLow}–${line.refHigh}` : '—')}
                  </Text>
                  <View style={[styles.cell, styles.cellFlag]}>
                    <StatusPill flag={line.statusFlag} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.emptyNote}>No structured test rows were extracted from this report.</Text>
        )}
      </View>

      {pipeline.length > 0 ? (
        <View style={styles.pipelineCard}>
          <Text style={styles.pipelineLabel}>Analysis pipeline</Text>
          <View style={styles.pipelineChips}>
            {pipeline.map((step, i) => (
              <React.Fragment key={step}>
                <View style={styles.pipelineChip}>
                  <Text style={styles.pipelineChipText}>{step.replace(/_/g, ' ')}</Text>
                </View>
                {i < pipeline.length - 1 ? <Text style={styles.pipelineArrow}>›</Text> : null}
              </React.Fragment>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const cardShadow = Platform.select({
  web: { boxShadow: '0 1px 3px rgba(15,23,42,0.08)' as unknown as number },
  default: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
});

const styles = StyleSheet.create({
  root: { gap: 14, paddingBottom: 8 },
  hero: {
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: '#fafbff',
    padding: 16,
    ...cardShadow,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  heroTitleBlock: { flex: 1 },
  heroBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  heroBadge: { fontSize: 11, fontWeight: '700', color: '#6366f1', textTransform: 'uppercase', letterSpacing: 0.6 },
  heroDate: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  heroSub: { fontSize: 12, color: '#64748b', marginTop: 4 },
  heroStatus: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  heroStatusText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 88,
    flexGrow: 1,
  },
  statChipText: { flex: 1 },
  statChipLabel: { fontSize: 9, color: '#64748b', fontWeight: '600', textTransform: 'uppercase' },
  statChipValue: { fontSize: 14, fontWeight: '800' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e8edf4',
    padding: 14,
    ...cardShadow,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  sectionIconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sectionHeaderText: { flex: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  sectionSubtitle: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  idGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idTile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#eef2f7',
    gap: 4,
  },
  idTileLabel: { fontSize: 9, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' },
  idTileValue: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  facilityRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  facilityText: { fontSize: 12, color: '#64748b', flex: 1 },
  modelBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  modelBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modelBadgeText: { fontSize: 10, fontWeight: '700', color: '#475569', textTransform: 'uppercase' },
  modelStatusBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  modelStatusPlaceholder: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  modelStatusText: { fontSize: 9, fontWeight: '700', color: '#059669', textTransform: 'uppercase' },
  modelStatusTextMuted: { color: '#b45309' },
  modelResultHero: { borderRadius: 12, borderWidth: 1, padding: 14, marginBottom: 12 },
  modelResultLabel: { fontSize: 11, fontWeight: '600', color: '#64748b', textTransform: 'uppercase' },
  modelResultValue: { fontSize: 28, fontWeight: '900', marginTop: 4, letterSpacing: -0.5 },
  modelResultSub: { fontSize: 13, color: '#475569', marginBottom: 10 },
  modelOutcomeRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  outcomeTile: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#eef2f7',
  },
  outcomeLabel: { fontSize: 9, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 },
  outcomeValue: { fontSize: 16, fontWeight: '800', textTransform: 'capitalize' },
  inputsBlock: { marginTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 10 },
  inputsTitle: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 },
  inputsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 12 },
  inputsLabel: { flex: 1.2, fontSize: 11, color: '#64748b' },
  inputsValue: { flex: 1, fontSize: 11, fontWeight: '700', color: '#0f172a', textAlign: 'right' },
  shapBlock: { marginBottom: 12 },
  shapTitle: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 6 },
  shapRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  shapFeature: { fontSize: 11, color: '#64748b', flex: 1 },
  shapValue: { fontSize: 11, fontWeight: '700', color: '#0f172a' },
  subSection: { marginTop: 4 },
  subSectionTitle: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 8 },
  compGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  compTile: {
    flexBasis: '30%',
    flexGrow: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#eef2f7',
  },
  compTileLabel: { fontSize: 10, color: '#64748b', fontWeight: '600', marginBottom: 4 },
  compTileValue: { fontSize: 18, fontWeight: '800' },
  compMiniTrack: { height: 4, backgroundColor: '#e2e8f0', borderRadius: 2, marginTop: 8, overflow: 'hidden' },
  compMiniFill: { height: '100%', borderRadius: 2 },
  forecastRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  forecastCol: { flex: 1, alignItems: 'center' },
  forecastBarWrap: { height: 80, justifyContent: 'flex-end', width: '100%', alignItems: 'center' },
  forecastBar: { width: '70%', borderRadius: 6, minHeight: 8 },
  forecastMonths: { fontSize: 10, color: '#64748b', marginTop: 6, fontWeight: '600' },
  forecastPct: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  riskRow: { marginTop: 4 },
  riskLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  riskLabel: { fontSize: 11, color: '#64748b' },
  riskValue: { fontSize: 11, fontWeight: '700' },
  riskTrack: { height: 6, backgroundColor: '#e2e8f0', borderRadius: 3, overflow: 'hidden' },
  riskFill: { height: '100%', borderRadius: 3 },
  featureList: { borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#f1f5f9' },
  featureRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 12, gap: 12 },
  featureRowAlt: { backgroundColor: '#fafbfc' },
  featureLabel: { flex: 1.2, fontSize: 11, color: '#64748b' },
  featureValue: { flex: 1, fontSize: 12, fontWeight: '700', color: '#0f172a', textAlign: 'right' },
  table: { borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#e8edf4' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  tableRowAlt: { backgroundColor: '#fafbfc' },
  tableRowFlagged: { backgroundColor: '#fffbeb' },
  tableHead: { backgroundColor: '#f1f5f9' },
  headText: { fontSize: 9, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  cell: { flex: 1, fontSize: 11 },
  cellName: { flex: 1.5 },
  cellRef: { flex: 1.1 },
  cellFlag: { flex: 0.7, alignItems: 'flex-end' },
  testName: { fontWeight: '600', color: '#334155' },
  resultValue: { fontWeight: '700' },
  unitText: { fontWeight: '400', color: '#94a3b8', fontSize: 10 },
  refMuted: { color: '#94a3b8', fontSize: 10 },
  statusPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  statusPillText: { fontSize: 9, fontWeight: '800' },
  emptyNote: { fontSize: 12, color: '#94a3b8', fontStyle: 'italic', textAlign: 'center', paddingVertical: 16 },
  pipelineCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pipelineLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 },
  pipelineChips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  pipelineChip: { backgroundColor: '#fff', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#e2e8f0' },
  pipelineChipText: { fontSize: 9, color: '#475569', fontWeight: '600' },
  pipelineArrow: { fontSize: 12, color: '#cbd5e1', fontWeight: '700' },
});
