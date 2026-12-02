package com.slot.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.slot.app.core.design.Tokens
import com.slot.app.data.DailyHealth
import com.slot.app.data.PtSession
import com.slot.app.data.SlotViewModel
import com.slot.app.data.Subject
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date

private val TRAINING_GREEN = Color(0xFF22C55E)

private data class BreakdownRow(
    val label: String,
    val value: String,
    val fraction: Float,
    val dot: String? = null,
)

private data class StreakStats(val current: Int, val longest: Int, val total: Int)

@Composable
fun StatsScreen(vm: SlotViewModel, modifier: Modifier = Modifier) {
    val study by vm.sessions.collectAsStateWithLifecycle()
    val allTasks by vm.allTasks.collectAsStateWithLifecycle()
    val taskStats by vm.taskStats.collectAsStateWithLifecycle()
    val subjects by vm.subjects.collectAsStateWithLifecycle()
    val pt by vm.ptSessions.collectAsStateWithLifecycle()
    val health by vm.dailyHealth.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()

    var range by rememberSaveable { mutableStateOf("week") }
    var section by rememberSaveable { mutableStateOf("academics") }
    var showMore by rememberSaveable { mutableStateOf(false) }

    val zone = ZoneId.systemDefault()
    val today = LocalDate.now()
    val termStartDate = profile.termStart?.let {
        runCatching { LocalDate.parse(it) }.getOrNull()
    }

    val rangeStartDate = when (range) {
        "month" -> today.withDayOfMonth(1)
        "term" -> termStartDate ?: today.minusDays(30)
        else -> today.with(DayOfWeek.MONDAY)
    }
    val earliestChart = today.minusDays(30)
    val chartStart = if (rangeStartDate.isBefore(earliestChart)) earliestChart else rangeStartDate
    val days = generateSequence(chartStart) { it.plusDays(1) }
        .takeWhile { !it.isAfter(today) }
        .toList()
        .ifEmpty { listOf(today) }
    val startInstant = rangeStartDate.atStartOfDay(zone).toInstant()

    fun inRange(date: Date?): Boolean =
        (date?.toInstant() ?: Instant.EPOCH) >= startInstant

    fun dayOf(date: Date?): LocalDate? = date?.toInstant()?.atZone(zone)?.toLocalDate()

    val studyRange = study.filter { inRange(it.startedAt) }.sumOf { it.durationMinutes }
    val studyAll = study.sumOf { it.durationMinutes }
    val ptRange = pt.filter { inRange(it.startedAt) }.sumOf { it.durationMinutes }
    val ptAll = pt.sumOf { it.durationMinutes }
    val ptRangeCount = pt.count { inRange(it.startedAt) }
    val kmRange = pt.filter { inRange(it.startedAt) }.sumOf { it.distanceKm ?: 0.0 }
    val ptRangeItems = pt.filter { inRange(it.startedAt) }
    val longestRunKm = pt.maxOfOrNull { it.distanceKm ?: 0.0 } ?: 0.0
    val elevationRange = ptRangeItems.sumOf { it.elevationGain ?: 0.0 }
    val caloriesRange = ptRangeItems.sumOf { it.calories ?: 0.0 }
    val runDistanceRange = ptRangeItems.filter { it.type == "run" }.sumOf { it.distanceKm ?: 0.0 }
    val runMinutesRange = ptRangeItems.filter { it.type == "run" }.sumOf { it.durationMinutes }
    val avgPace = if (runDistanceRange > 0) {
        val seconds = runMinutesRange * 60.0 / runDistanceRange
        "%d:%02d /km".format((seconds / 60).toInt(), (seconds % 60).toInt())
    } else {
        "—"
    }
    val avgSessionMinutes = if (ptRangeCount > 0) ptRange / ptRangeCount else 0

    val runItems = pt.filter { it.type == "run" }
    val allRunKm = runItems.sumOf { it.distanceKm ?: 0.0 }
    val allRunMinutes = runItems.sumOf { it.durationMinutes }
    val avgPaceAll = paceLabel(allRunMinutes, allRunKm)
    val fastestPaceAll = runItems
        .mapNotNull { session ->
            val km = session.distanceKm ?: 0.0
            if (km > 0) session.durationMinutes / km else null
        }
        .minOrNull()
        ?.let { paceFromPerKm(it) }
        ?: "—"
    val avgSessionAll = if (pt.isNotEmpty()) ptAll / pt.size else 0
    val longestSessionAll = pt.maxOfOrNull { it.durationMinutes } ?: 0
    val totalElevationAll = pt.sumOf { it.elevationGain ?: 0.0 }
    val totalCaloriesAll = pt.sumOf { it.calories ?: 0.0 }
    val trainingDatesAll = pt.mapNotNull { dayOf(it.startedAt) }
    val activeDayCount = trainingDatesAll.toSet().size
    val longestTrainingStreak = run {
        val sorted = trainingDatesAll.distinct().sorted()
        var best = 0
        var run = 0
        var previous: LocalDate? = null
        for (day in sorted) {
            run = if (previous != null && previous.plusDays(1) == day) run + 1 else 1
            previous = day
            if (run > best) best = run
        }
        best
    }
    val trainingStart = pt.mapNotNull { it.startedAt?.toInstant() }.minOrNull()
    val trainingWeeks = trainingStart?.let {
        maxOf(1.0, (Instant.now().toEpochMilli() - it.toEpochMilli()) / (7.0 * 24 * 60 * 60 * 1000))
    } ?: 1.0
    val sessionsPerWeek = pt.size / trainingWeeks
    val monthStartInstant = today.withDayOfMonth(1).atStartOfDay(zone).toInstant()
    val monthMinutes = pt
        .filter { (it.startedAt?.toInstant() ?: Instant.EPOCH) >= monthStartInstant }
        .sumOf { it.durationMinutes }
    val last30Start = today.minusDays(30).atStartOfDay(zone).toInstant()
    val last30Items = pt.filter { (it.startedAt?.toInstant() ?: Instant.EPOCH) >= last30Start }
    val last30Minutes = last30Items.sumOf { it.durationMinutes }
    val avgHrAll = pt.mapNotNull { it.avgHr }.takeIf { it.isNotEmpty() }?.average()
    val maxHrAll = pt.maxOfOrNull { it.maxHr ?: 0.0 } ?: 0.0
    val restDays = trainingStart?.let {
        val days = ((Instant.now().toEpochMilli() - it.toEpochMilli()) / (24 * 60 * 60 * 1000)).toInt()
        maxOf(0, days - activeDayCount)
    } ?: 0

    val weeklyLoad = run {
        val thisMonday = today.with(DayOfWeek.MONDAY)
        (11 downTo 0).map { offset ->
            val start = thisMonday.minusWeeks(offset.toLong())
            val next = start.plusWeeks(1)
            val items = pt.filter { session ->
                val date = dayOf(session.startedAt) ?: return@filter false
                !date.isBefore(start) && date.isBefore(next)
            }
            WeeklyPoint(
                start = start,
                minutes = items.sumOf { it.durationMinutes },
                km = items.sumOf { it.distanceKm ?: 0.0 },
            )
        }
    }

    val pacePoints = pt
        .filter { it.type == "run" && (it.distanceKm ?: 0.0) > 0 }
        .sortedBy { it.startedAt?.time ?: 0L }
        .takeLast(12)
        .map { (it.durationMinutes * 60.0) / (it.distanceKm as Double) }

    val doneAll = taskStats
    val doneRange = allTasks.count { it.status == "done" && inRange(it.completedAt) }
    val open = allTasks.count { it.status != "done" && !it.archived }

    val bySubject: List<Pair<Subject, Int>> = subjects
        .filterNot { it.archived }
        .map { subject ->
            subject to study
                .filter { it.subjectId == subject.id && inRange(it.startedAt) }
                .sumOf { it.durationMinutes }
        }
        .filter { it.second > 0 }
        .sortedByDescending { it.second }
        .take(5)

    val byType: List<Pair<String, Int>> = listOf("run", "football", "gym", "other")
        .map { type -> type to pt.filter { it.type == type && inRange(it.startedAt) }.sumOf { it.durationMinutes } }
        .filter { it.second > 0 }
        .sortedByDescending { it.second }

    val studyByDay: Map<LocalDate, Int> = study
        .mapNotNull { session -> dayOf(session.startedAt)?.let { it to session.durationMinutes } }
        .groupBy({ it.first }, { it.second })
        .mapValues { (_, values) -> values.sum() }

    val ptByDay: Map<LocalDate, Int> = pt
        .mapNotNull { session -> dayOf(session.startedAt)?.let { it to session.durationMinutes } }
        .groupBy({ it.first }, { it.second })
        .mapValues { (_, values) -> values.sum() }

    val studyStreak = streakFor(studyByDay)
    val ptStreak = streakFor(ptByDay)

    val recentHealth = health.filter {
        val date = runCatching { LocalDate.parse(it.date) }.getOrNull() ?: return@filter false
        !date.isBefore(today.minusDays(6)) && !date.isAfter(today)
    }
    val avgSleep = recentHealth.mapNotNull { it.sleepMinutes }.takeIf { it.isNotEmpty() }?.average()
    val avgSteps = recentHealth.mapNotNull { it.steps }.takeIf { it.isNotEmpty() }?.average()
    val avgHrv = recentHealth.mapNotNull { it.hrv }.takeIf { it.isNotEmpty() }?.average()
    val latestHealth = recentHealth.firstOrNull()
    val latestScore = latestHealth?.sleepScore

    fun rowsFor(pairs: List<Pair<String, Int>>, dots: List<String?>): List<BreakdownRow> {
        if (pairs.isEmpty()) return emptyList()
        val max = pairs.maxOf { it.second }.coerceAtLeast(1).toFloat()
        return pairs.mapIndexed { index, (label, minutes) ->
            BreakdownRow(label, hours(minutes), minutes / max, dots.getOrNull(index))
        }
    }

    val subjectRows = rowsFor(
        bySubject.map { it.first.name to it.second },
        bySubject.map { it.first.color },
    )
    val typeRows = rowsFor(
        byType.map { typeLabel(it.first) to it.second },
        byType.map { typeColorName(it.first) },
    )

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = Tokens.Space.s4, vertical = Tokens.Space.s6),
        verticalArrangement = Arrangement.spacedBy(Tokens.Space.s6),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(Tokens.Space.s1)) {
            Text("Stats", style = MaterialTheme.typography.headlineSmall)
            Text(
                "Study, training and recovery at a glance.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(Tokens.Space.s1)) {
            StatsFilterBar(
                range = range,
                onRange = { range = it },
                section = section,
                onSection = { section = it },
            )
            Text(
                when (range) {
                    "month" -> "This month"
                    "term" -> profile.termName?.takeIf { it.isNotBlank() } ?: "This term"
                    else -> "This week"
                },
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                letterSpacing = 1.2.sp,
            )
        }

        if (section == "academics") {
        Column(verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            SectionLabel("Academics", icon = Icons.Filled.DateRange)

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                StatCard(
                    label = "Studied",
                    value = hours(studyRange),
                    hint = "total ${hours(studyAll)}",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.DateRange,
                )
                StatCard(
                    label = "Tasks done",
                    value = doneRange.toString(),
                    hint = "$doneAll all time · $open open",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.CheckCircle,
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                StatCard(
                    label = "Study all time",
                    value = hours(studyAll),
                    hint = "${study.size} sessions",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.List,
                )
                StatCard(
                    label = "Completed all time",
                    value = doneAll.toString(),
                    hint = "${subjects.size} subjects",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.Star,
                )
            }

            ChartCard(
                title = "Study",
                total = hours(studyRange),
                values = days.map { studyByDay[it] ?: 0 },
                days = days,
                color = MaterialTheme.colorScheme.primary,
                emptyText = "No study logged in this range.",
            )

            BreakdownCard(
                title = "By subject",
                rows = subjectRows,
                emptyText = "No study in this range.",
            )

            HeatmapCard(
                title = "Study heatmap",
                streak = studyStreak,
                values = studyByDay,
                color = MaterialTheme.colorScheme.primary,
            )
        }
        } else {

        Column(verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            SectionLabel("Physical training", icon = Icons.Filled.Favorite)

            Text(
                if (studyRange + ptRange > 0) {
                    "Study ${Math.round(studyRange * 100f / (studyRange + ptRange))}% · training ${Math.round(ptRange * 100f / (studyRange + ptRange))}%"
                } else {
                    "No study or training in this range"
                },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                StatCard(
                    label = "Trained",
                    value = hours(ptRange),
                    hint = "total ${hours(ptAll)}",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.Favorite,
                )
                StatCard(
                    label = "Sessions",
                    value = ptRangeCount.toString(),
                    hint = "${pt.size} all time",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.CheckCircle,
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                StatCard(
                    label = "Distance",
                    value = "%.1f km".format(kmRange),
                    hint = "avg pace $avgPace",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.PlayArrow,
                )
                StatCard(
                    label = "Longest run",
                    value = "%.1f km".format(longestRunKm),
                    hint = "personal best",
                    modifier = Modifier.weight(1f),
                    icon = Icons.Filled.Star,
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                StatCard(
                    label = "Elevation",
                    value = "${Math.round(elevationRange)} m",
                    hint = "this range",
                    modifier = Modifier.weight(1f),
                )
                StatCard(
                    label = "Calories",
                    value = "${Math.round(caloriesRange)} kcal",
                    hint = "this range",
                    modifier = Modifier.weight(1f),
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                StatCard(
                    label = "Avg session",
                    value = if (ptRangeCount > 0) "$avgSessionMinutes min" else "—",
                    hint = "training",
                    modifier = Modifier.weight(1f),
                )
                StatCard(
                    label = "Balance",
                    value = if (studyRange + ptRange > 0) {
                        "${Math.round(studyRange * 100f / (studyRange + ptRange))}%"
                    } else {
                        "—"
                    },
                    hint = "study",
                    modifier = Modifier.weight(1f),
                )
            }

            ChartCard(
                title = "Training",
                total = hours(ptRange),
                values = days.map { ptByDay[it] ?: 0 },
                days = days,
                color = TRAINING_GREEN,
                emptyText = "No training logged in this range.",
            )

            BreakdownCard(
                title = "By type",
                rows = typeRows,
                emptyText = "No training in this range.",
            )

            HeatmapCard(
                title = "Training heatmap",
                streak = ptStreak,
                values = ptByDay,
                color = TRAINING_GREEN,
            )

            TextButton(
                onClick = { showMore = !showMore },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(if (showMore) "Show less" else "Show more stats")
            }

            if (showMore) {
                WeeklyLoadCard(weeklyLoad)

                PaceTrendCard(pacePoints)

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Total sessions",
                        value = pt.size.toString(),
                        hint = "${runItems.size} runs",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Distance all time",
                        value = "%.1f km".format(allRunKm),
                        hint = "%.1f km per run".format(if (runItems.isNotEmpty()) allRunKm / runItems.size else 0.0),
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Elevation all time",
                        value = "${Math.round(totalElevationAll)} m",
                        hint = "climbing",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Calories all time",
                        value = "${Math.round(totalCaloriesAll)} kcal",
                        hint = "burned",
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Avg session",
                        value = "$avgSessionAll min",
                        hint = "longest $longestSessionAll min",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Active days",
                        value = activeDayCount.toString(),
                        hint = "$longestTrainingStreak day best streak",
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Avg pace all time",
                        value = avgPaceAll,
                        hint = "fastest $fastestPaceAll",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Sessions per week",
                        value = "%.1f".format(sessionsPerWeek),
                        hint = "%.1f h average".format(ptAll / trainingWeeks / 60.0),
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "This month",
                        value = hours(monthMinutes),
                        hint = "month to date",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Last 30 days",
                        value = hours(last30Minutes),
                        hint = "${last30Items.size} sessions",
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Average HR",
                        value = avgHrAll?.let { "${Math.round(it)} bpm" } ?: "—",
                        hint = if (maxHrAll > 0) "max ${Math.round(maxHrAll)} bpm" else "no HR data",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Rest days",
                        value = restDays.toString(),
                        hint = "since your first session",
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Runs",
                        value = runItems.size.toString(),
                        hint = "%.1f h on feet".format(allRunMinutes / 60.0),
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Football",
                        value = pt.count { it.type == "football" }.toString(),
                        hint = "sessions",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Gym",
                        value = pt.count { it.type == "gym" }.toString(),
                        hint = "sessions",
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            if (recentHealth.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    StatCard(
                        label = "Sleep",
                        value = latestHealth?.sleepMinutes?.let { sleepLabel(it.toDouble()) } ?: "—",
                        hint = avgSleep?.let {
                            "7d avg ${sleepLabel(it)}" + (latestScore?.let { score -> " · score $score" } ?: "")
                        } ?: "no data",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Steps",
                        value = latestHealth?.steps?.let { "%,d".format(it) } ?: "—",
                        hint = avgSteps?.let { "7d avg %,.0f".format(it) } ?: "no data",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "HRV",
                        value = latestHealth?.hrv?.let { "${Math.round(it)} ms" } ?: "—",
                        hint = avgHrv?.let { "7d avg ${Math.round(it)} ms" } ?: "no data",
                        modifier = Modifier.weight(1f),
                    )
                }
            } else {
                EmptyHint(
                    "No recovery data",
                    "Connect Garmin in Settings to sync sleep, steps and HRV.",
                )
            }
        }
        }
        Spacer(Modifier.height(Tokens.Space.s4))
    }
}

private fun streakFor(values: Map<LocalDate, Int>): StreakStats {
    val today = LocalDate.now()
    val days = (83 downTo 0).map { today.minusDays(it.toLong()) }
    var current = 0
    for (index in days.indices.reversed()) {
        if ((values[days[index]] ?: 0) > 0) current += 1 else break
    }
    var longest = 0
    var run = 0
    for (day in days) {
        if ((values[day] ?: 0) > 0) {
            run += 1
            if (run > longest) longest = run
        } else {
            run = 0
        }
    }
    val active = days.count { (values[it] ?: 0) > 0 }
    return StreakStats(current, maxOf(longest, current), active)
}

private fun sleepLabel(minutes: Double): String {
    val whole = minutes.toInt()
    return "${whole / 60}h ${whole % 60}m"
}

@Composable
private fun StatsFilterBar(
    range: String,
    onRange: (String) -> Unit,
    section: String,
    onSection: (String) -> Unit,
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(Tokens.Radius.pill))
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(Tokens.Radius.pill))
            .padding(2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        listOf("week" to "Week", "month" to "Month", "term" to "Term").forEach { (value, label) ->
            CompactSegment(label = label, selected = range == value) { onRange(value) }
        }
        Box(
            Modifier
                .padding(horizontal = Tokens.Space.s1)
                .width(1.dp)
                .height(18.dp)
                .background(MaterialTheme.colorScheme.outline),
        )
        listOf("academics" to "Academics", "training" to "Training").forEach { (value, label) ->
            CompactSegment(label = label, selected = section == value) { onSection(value) }
        }
    }
}

@Composable
private fun CompactSegment(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        style = MaterialTheme.typography.labelMedium,
        color = if (selected) {
            MaterialTheme.colorScheme.primary
        } else {
            MaterialTheme.colorScheme.onSurfaceVariant
        },
        maxLines = 1,
        modifier = Modifier
            .clip(RoundedCornerShape(Tokens.Radius.pill))
            .background(
                if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                else Color.Transparent,
            )
            .clickable(onClick = onClick)
            .padding(horizontal = Tokens.Space.s3, vertical = 6.dp),
    )
}

@Composable
private fun SectionLabel(text: String, icon: androidx.compose.ui.graphics.vector.ImageVector? = null) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
    ) {
        if (icon != null) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = MaterialTheme.colorScheme.primary,
            )
        }
        Text(
            text = text.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            letterSpacing = 1.2.sp,
        )
    }
}

@Composable
private fun ChartCard(
    title: String,
    total: String,
    values: List<Int>,
    days: List<LocalDate>,
    color: Color,
    emptyText: String,
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(
            modifier = Modifier.padding(Tokens.Space.s4),
            verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    title,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Medium,
                )
                Text(
                    total,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            DayBars(values = values, days = days, color = color)

            if (values.all { it == 0 }) {
                Text(
                    emptyText,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun DayBars(values: List<Int>, days: List<LocalDate>, color: Color) {
    val max = maxOf(60, values.maxOrNull() ?: 0)
    val compact = values.size > 10
    val labelEvery = if (values.size <= 7) 1 else if (values.size <= 14) 2 else 5

    Column {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(104.dp),
            horizontalArrangement = Arrangement.spacedBy(if (compact) 2.dp else Tokens.Space.s2),
            verticalAlignment = Alignment.Bottom,
        ) {
            values.forEach { value ->
                val fraction = if (value <= 0) {
                    0.015f
                } else {
                    (value.toFloat() / max).coerceIn(0.06f, 1f)
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(fraction)
                        .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                        .background(
                            if (value > 0) color else MaterialTheme.colorScheme.outlineVariant,
                        ),
                )
            }
        }

        Spacer(Modifier.height(Tokens.Space.s2))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(if (compact) 2.dp else Tokens.Space.s2),
        ) {
            days.forEachIndexed { index, day ->
                val show = index % labelEvery == 0 || index == days.lastIndex
                Text(
                    text = if (!show) "" else if (days.size <= 7) {
                        day.dayOfWeek.name.take(1)
                    } else {
                        day.dayOfMonth.toString()
                    },
                    modifier = Modifier.weight(1f),
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (index == days.lastIndex) {
                        MaterialTheme.colorScheme.onSurface
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun HeatmapCard(
    title: String,
    streak: StreakStats,
    values: Map<LocalDate, Int>,
    color: Color,
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(
            modifier = Modifier.padding(Tokens.Space.s4),
            verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        title,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium,
                    )
                    Text(
                        "Last 12 weeks",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        "${streak.current} day streak",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(
                        "best ${streak.longest} · ${streak.total} active days",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Heatmap(values = values, color = color)
        }
    }
}

@Composable
private fun Heatmap(values: Map<LocalDate, Int>, color: Color) {
    val today = LocalDate.now()
    val start = today.with(DayOfWeek.MONDAY).minusWeeks(11)
    val max = maxOf(1, values.values.maxOrNull() ?: 0)

    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        for (week in 0 until 12) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                for (dayIndex in 0 until 7) {
                    val date = start.plusDays((week * 7 + dayIndex).toLong())
                    val value = values[date] ?: 0
                    val future = date.isAfter(today)
                    val level = if (value <= 0) 0 else maxOf(1, (value * 4 + max - 1) / max)
                    Box(
                        Modifier
                            .size(12.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(
                                when {
                                    future -> Color.Transparent
                                    level == 0 -> MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)
                                    else -> color.copy(alpha = 0.25f + level * 0.19f)
                                },
                            ),
                    )
                }
            }
        }
    }
}

@Composable
private fun BreakdownCard(
    title: String,
    rows: List<BreakdownRow>,
    emptyText: String,
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(
            modifier = Modifier.padding(Tokens.Space.s4),
            verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
        ) {
            Text(
                title,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
            )

            if (rows.isEmpty()) {
                Text(
                    emptyText,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                rows.forEach { row ->
                    Column(verticalArrangement = Arrangement.spacedBy(Tokens.Space.s1)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
                            ) {
                                if (row.dot != null) {
                                    Box(
                                        Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(tagColor(row.dot)),
                                    )
                                }
                                Text(
                                    text = row.label,
                                    style = MaterialTheme.typography.bodyMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Text(
                                text = row.value,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        ProgressBar(row.fraction)
                    }
                }
            }
        }
    }
}

private data class WeeklyPoint(val start: LocalDate, val minutes: Int, val km: Double)

private fun paceFromSeconds(seconds: Double): String =
    "%d:%02d /km".format((seconds / 60).toInt(), (seconds % 60).toInt())

@Composable
private fun WeeklyLoadCard(weeks: List<WeeklyPoint>) {
    val maxMinutes = (weeks.maxOfOrNull { it.minutes } ?: 0).coerceAtLeast(1)
    val maxKm = (weeks.maxOfOrNull { it.km } ?: 0.0).coerceAtLeast(1.0)

    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(
            modifier = Modifier.padding(Tokens.Space.s4),
            verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Weekly load", style = MaterialTheme.typography.titleSmall)
                Text(
                    "last 12 weeks",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth().height(110.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                weeks.forEach { week ->
                    Row(
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.spacedBy(1.dp),
                    ) {
                        Box(
                            Modifier
                                .weight(1f)
                                .fillMaxHeight((week.minutes.toFloat() / maxMinutes).coerceIn(0.03f, 1f))
                                .clip(RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp))
                                .background(MaterialTheme.colorScheme.primary),
                        )
                        Box(
                            Modifier
                                .weight(1f)
                                .fillMaxHeight((week.km / maxKm).toFloat().coerceIn(0.03f, 1f))
                                .clip(RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp))
                                .background(TRAINING_GREEN),
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Box(Modifier.size(6.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary))
                        Text("minutes", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Box(Modifier.size(6.dp).clip(CircleShape).background(TRAINING_GREEN))
                        Text("km", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Text(
                    "${weeks.firstOrNull()?.start?.format(java.time.format.DateTimeFormatter.ofPattern("d MMM")) ?: ""} – ${weeks.lastOrNull()?.start?.format(java.time.format.DateTimeFormatter.ofPattern("d MMM")) ?: ""}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun PaceTrendCard(points: List<Double>) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(
            modifier = Modifier.padding(Tokens.Space.s4),
            verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Pace trend", style = MaterialTheme.typography.titleSmall)
                Text(
                    "last 12 runs",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            if (points.size < 2) {
                Text(
                    "Log at least two runs with distance to see a pace trend.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                val min = points.min()
                val max = points.max()
                val span = (max - min).coerceAtLeast(1.0)
                Row(
                    modifier = Modifier.fillMaxWidth().height(96.dp),
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    points.forEach { paceSeconds ->
                        val fraction = 1f - ((paceSeconds - min) / span).toFloat()
                        Box(
                            Modifier
                                .weight(1f)
                                .fillMaxHeight(fraction.coerceIn(0.15f, 1f))
                                .clip(RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp))
                                .background(MaterialTheme.colorScheme.primary),
                        )
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        "fastest ${paceFromSeconds(min)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        "slowest ${paceFromSeconds(max)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}
@Composable
fun SessionDetailDialog(
    session: PtSession,
    onDismiss: () -> Unit,
    onDelete: (() -> Unit)? = null,
) {
    val distance = session.distanceKm ?: 0.0
    val pace = if (distance > 0) {
        val seconds = session.durationMinutes * 60.0 / distance
        "%d:%02d /km".format((seconds / 60).toInt(), (seconds % 60).toInt())
    } else {
        null
    }
    val speed = if (distance > 0 && session.durationMinutes > 0) {
        distance / session.durationMinutes * 60.0
    } else {
        null
    }
    val climbPerKm = if (distance > 0) session.elevationGain?.let { it / distance } else null
    val caloriesPerHour = session.calories?.takeIf { session.durationMinutes > 0 }?.let {
        it / session.durationMinutes * 60.0
    }
    val accent = tagColor(typeColorName(session.type))
    val icon = when (session.type) {
        "run" -> Icons.Filled.PlayArrow
        "football" -> Icons.Filled.Star
        "gym" -> Icons.Filled.Favorite
        else -> Icons.Filled.Info
    }
    val source = when (session.source) {
        "garmin-api", "garmin-json" -> "Garmin"
        "strava-csv" -> "Strava"
        else -> "Manual"
    }
    val details = listOf(
        "Average HR" to (session.avgHr?.let { "${Math.round(it)} bpm" } ?: "—"),
        "Max HR" to (session.maxHr?.let { "${Math.round(it)} bpm" } ?: "—"),
        "Elevation" to (session.elevationGain?.let { "${Math.round(it)} m" } ?: "—"),
        "Calories" to (session.calories?.let { "${Math.round(it)} kcal" } ?: "—"),
        "Avg speed" to (speed?.let { "%.1f km/h".format(it) } ?: "—"),
        "Climb per km" to (climbPerKm?.let { "${Math.round(it)} m/km" } ?: "—"),
        "Calories / hour" to (caloriesPerHour?.let { "${Math.round(it)} kcal" } ?: "—"),
        "Logged" to source,
    )

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(Tokens.Radius.sheet),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        ) {
            Column(
                modifier = Modifier
                    .padding(Tokens.Space.s5)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
            ) {
                Row(
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
                ) {
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(RoundedCornerShape(Tokens.Radius.card))
                            .background(accent.copy(alpha = 0.14f)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(26.dp))
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            session.title ?: typeLabel(session.type),
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        session.startedAt?.let {
                            Text(
                                dateLabel(it),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
                            Text(
                                typeLabel(session.type),
                                style = MaterialTheme.typography.labelSmall,
                                color = accent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(Tokens.Radius.pill))
                                    .background(accent.copy(alpha = 0.12f))
                                    .padding(horizontal = Tokens.Space.s2, vertical = 2.dp),
                            )
                            Text(
                                source,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(Tokens.Radius.pill))
                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                                    .padding(horizontal = Tokens.Space.s2, vertical = 2.dp),
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(Tokens.Radius.card))
                        .background(accent.copy(alpha = 0.10f))
                        .padding(Tokens.Space.s2),
                    horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
                ) {
                    HeroStat("Distance", if (distance > 0) "%.2f km".format(distance) else "—", Modifier.weight(1f))
                    HeroStat("Time", "${session.durationMinutes} min", Modifier.weight(1f))
                    HeroStat(
                        if (session.type == "run") "Pace" else "Speed",
                        pace ?: speed?.let { "%.1f km/h".format(it) } ?: "—",
                        Modifier.weight(1f),
                    )
                }

                Text(
                    "DETAILS",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    letterSpacing = 1.2.sp,
                )

                details.chunked(2).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
                        row.forEach { (label, value) ->
                            MiniDetail(label, value, Modifier.weight(1f))
                        }
                        if (row.size == 1) Spacer(Modifier.weight(1f))
                    }
                }

                session.notes?.takeIf { it.isNotBlank() }?.let { note ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Tokens.Radius.chip))
                            .background(MaterialTheme.colorScheme.surfaceVariant)
                            .padding(Tokens.Space.s3),
                    ) {
                        Text(
                            "NOTES",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(note, style = MaterialTheme.typography.bodySmall)
                    }
                }

                if (session.source == "garmin-api") {
                    Text(
                        "Heart rate, elevation and calories come from Garmin. Splits and the map are on the watch.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    onDelete?.let { delete ->
                        TextButton(
                            onClick = {
                                delete()
                                onDismiss()
                            },
                        ) { Text("Delete", color = MaterialTheme.colorScheme.error) }
                    }
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = onDismiss) { Text("Close") }
                }
            }
        }
    }
}

@Composable
private fun HeroStat(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(Tokens.Radius.chip))
            .background(MaterialTheme.colorScheme.surface)
            .padding(horizontal = Tokens.Space.s2, vertical = Tokens.Space.s3),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            label.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
        Text(
            value,
            style = MaterialTheme.typography.titleMedium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun MiniDetail(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(Tokens.Radius.chip))
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .padding(horizontal = Tokens.Space.s3, vertical = Tokens.Space.s2),
    ) {
        Text(
            label.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
        Text(
            value,
            style = MaterialTheme.typography.bodyMedium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
