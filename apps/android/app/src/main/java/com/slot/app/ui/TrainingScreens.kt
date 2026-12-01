package com.slot.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.slot.app.core.design.Tokens
import com.slot.app.data.PtSession
import com.slot.app.data.SlotViewModel
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

fun typeLabel(type: String): String = when (type) {
    "run" -> "Run"
    "football" -> "Football"
    "gym" -> "Gym"
    else -> "Training"
}

fun typeColorName(type: String): String = when (type) {
    "run" -> "indigo"
    "football" -> "emerald"
    "gym" -> "amber"
    else -> "violet"
}

fun hours(minutes: Int): String = "%.1f h".format(minutes / 60.0)

fun paceLabel(minutes: Int, km: Double): String = if (km <= 0) {
    "—"
} else {
    val seconds = minutes * 60.0 / km
    "%d:%02d /km".format((seconds / 60).toInt(), (seconds % 60).toInt())
}

fun paceFromPerKm(value: Double): String {
    val whole = value.toInt()
    val seconds = Math.round((value - whole) * 60).toInt()
    return "%d:%02d /km".format(whole, seconds)
}

@Composable
fun TrainingScreen(vm: SlotViewModel, modifier: Modifier = Modifier) {
    val sessions by vm.ptSessions.collectAsStateWithLifecycle()
    var addOpen by remember { mutableStateOf(false) }
    var detail by remember { mutableStateOf<PtSession?>(null) }
    var deleteTarget by remember { mutableStateOf<PtSession?>(null) }
    var visibleCount by remember { mutableStateOf(12) }

    val weekStart = remember {
        LocalDate.now()
            .with(java.time.DayOfWeek.MONDAY)
            .atStartOfDay(ZoneId.systemDefault())
            .toInstant()
    }

    val week = sessions.filter { (it.startedAt?.toInstant() ?: Instant.EPOCH) >= weekStart }
    val weekMinutes = week.sumOf { it.durationMinutes }
    val weekKm = week.sumOf { it.distanceKm ?: 0.0 }
    val allMinutes = sessions.sumOf { it.durationMinutes }
    val longestRunKm = sessions.maxOfOrNull { it.distanceKm ?: 0.0 } ?: 0.0
    val totalElevation = sessions.sumOf { it.elevationGain ?: 0.0 }
    val totalCalories = sessions.sumOf { it.calories ?: 0.0 }
    val weekRunKm = week.filter { it.type == "run" }.sumOf { it.distanceKm ?: 0.0 }
    val weekRunMinutes = week.filter { it.type == "run" }.sumOf { it.durationMinutes }
    val avgPace = if (weekRunKm > 0) {
        val seconds = weekRunMinutes * 60.0 / weekRunKm
        "%d:%02d /km".format((seconds / 60).toInt(), (seconds % 60).toInt())
    } else {
        "—"
    }

    val runSessions = sessions.filter { it.type == "run" }
    val allRunKm = runSessions.sumOf { it.distanceKm ?: 0.0 }
    val allRunMinutes = runSessions.sumOf { it.durationMinutes }
    val avgPaceAll = paceLabel(allRunMinutes, allRunKm)
    val fastestPace = runSessions
        .mapNotNull { session ->
            val km = session.distanceKm ?: 0.0
            if (km > 0) session.durationMinutes / km else null
        }
        .minOrNull()
        ?.let { paceFromPerKm(it) }
        ?: "—"
    val avgSessionMinutes = if (sessions.isNotEmpty()) allMinutes / sessions.size else 0
    val longestSessionMinutes = sessions.maxOfOrNull { it.durationMinutes } ?: 0
    val activeDates = sessions.mapNotNull { it.startedAt?.toInstant()?.atZone(ZoneId.systemDefault())?.toLocalDate() }
    val activeDays = activeDates.toSet().size
    val trainingDays = activeDates.toSet()
    val todayDate = LocalDate.now()
    var streak = 0
    if (trainingDays.contains(todayDate) || trainingDays.contains(todayDate.minusDays(1))) {
        var cursor = if (trainingDays.contains(todayDate)) todayDate else todayDate.minusDays(1)
        while (trainingDays.contains(cursor)) {
            streak += 1
            cursor = cursor.minusDays(1)
        }
    }
    val avgHr = sessions.mapNotNull { it.avgHr }.takeIf { it.isNotEmpty() }?.average()
    val maxHr = sessions.maxOfOrNull { it.maxHr ?: 0.0 } ?: 0.0
    val weekElevation = week.sumOf { it.elevationGain ?: 0.0 }
    val weekCalories = week.sumOf { it.calories ?: 0.0 }
    val last30Start = todayDate.minusDays(30).atStartOfDay(ZoneId.systemDefault()).toInstant()
    val last30 = sessions.filter { (it.startedAt?.toInstant() ?: Instant.EPOCH) >= last30Start }
    val last30Minutes = last30.sumOf { it.durationMinutes }
    val earliest = sessions.mapNotNull { it.startedAt?.toInstant() }.minOrNull()
    val weeksSpan = earliest?.let {
        maxOf(1.0, (Instant.now().toEpochMilli() - it.toEpochMilli()) / (7.0 * 24 * 60 * 60 * 1000))
    } ?: 1.0
    val sessionsPerWeek = sessions.size / weeksSpan
    val avgDistancePerRun = if (runSessions.isNotEmpty()) allRunKm / runSessions.size else 0.0
    val mostActiveDay = trainingDays
        .groupingBy { it.dayOfWeek.value }
        .eachCount()
        .maxByOrNull { it.value }
        ?.key
        ?.let { DAY_LABELS.getOrNull(it - 1) }
        ?: "—"
    val typeCounts = sessions.groupingBy { it.type }.eachCount()
    val zone = ZoneId.systemDefault()
    val monthStart = todayDate.withDayOfMonth(1).atStartOfDay(zone).toInstant()
    val monthMinutes = sessions
        .filter { (it.startedAt?.toInstant() ?: Instant.EPOCH) >= monthStart }
        .sumOf { it.durationMinutes }
    val longestStreak = run {
        val sorted = trainingDays.sorted()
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
    val restDays = maxOf(0, weeksSpan.toInt() * 7 - activeDays)
    val minutesPerActiveDay = if (activeDays > 0) allMinutes / activeDays else 0

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(Tokens.Space.s4),
        verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Training", style = MaterialTheme.typography.headlineSmall)
            Button(onClick = { addOpen = true }) { Text("Log") }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "This week",
                value = hours(weekMinutes),
                hint = "${week.size} sessions · %.1f km".format(weekKm),
                modifier = Modifier.weight(1f),
                icon = Icons.Filled.DateRange,
            )
            StatCard(
                label = "All time",
                value = hours(allMinutes),
                hint = "${sessions.size} sessions",
                modifier = Modifier.weight(1f),
                icon = Icons.Filled.List,
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Longest run",
                value = "%.1f km".format(longestRunKm),
                hint = "personal best",
                modifier = Modifier.weight(1f),
                icon = Icons.Filled.Star,
            )
            StatCard(
                label = "Average pace",
                value = avgPace,
                hint = "runs this week",
                modifier = Modifier.weight(1f),
                icon = Icons.Filled.PlayArrow,
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Elevation",
                value = "${Math.round(totalElevation)} m",
                hint = "all time",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Calories",
                value = "${Math.round(totalCalories)} kcal",
                hint = "all time",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Distance this week",
                value = "%.1f km".format(weekKm),
                hint = "${week.size} sessions",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Disciplines",
                value = sessions.map { it.type }.toSet().size.toString(),
                hint = "types logged",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Total sessions",
                value = sessions.size.toString(),
                hint = "${runSessions.size} runs",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Active days",
                value = activeDays.toString(),
                hint = "$streak day streak",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Avg session",
                value = "$avgSessionMinutes min",
                hint = "all time",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Longest session",
                value = "$longestSessionMinutes min",
                hint = "single session",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Average HR",
                value = avgHr?.let { "${Math.round(it)} bpm" } ?: "—",
                hint = "across sessions",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Max HR",
                value = if (maxHr > 0) "${Math.round(maxHr)} bpm" else "—",
                hint = "highest recorded",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Elevation this week",
                value = "${Math.round(weekElevation)} m",
                hint = "climbing",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Calories this week",
                value = "${Math.round(weekCalories)} kcal",
                hint = "burned",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Avg pace all time",
                value = avgPaceAll,
                hint = "every run",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Fastest pace",
                value = fastestPace,
                hint = "best run",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Sessions per week",
                value = "%.1f".format(sessionsPerWeek),
                hint = "since you started",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Avg distance",
                value = "%.1f km".format(avgDistancePerRun),
                hint = "per run",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Last 30 days",
                value = hours(last30Minutes),
                hint = "${last30.size} sessions",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Most active day",
                value = mostActiveDay,
                hint = "by session count",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Runs",
                value = (typeCounts["run"] ?: 0).toString(),
                hint = "%.1f km total".format(allRunKm),
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Football",
                value = (typeCounts["football"] ?: 0).toString(),
                hint = "matches",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Gym",
                value = (typeCounts["gym"] ?: 0).toString(),
                hint = "sessions",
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
                label = "Longest streak",
                value = "$longestStreak d",
                hint = "$activeDays active days",
                modifier = Modifier.weight(1f),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Rest days",
                value = restDays.toString(),
                hint = "since you started",
                modifier = Modifier.weight(1f),
            )
            StatCard(
                label = "Minutes per active day",
                value = "$minutesPerActiveDay min",
                hint = "average",
                modifier = Modifier.weight(1f),
            )
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        SectionTitle("Sessions", icon = Icons.Filled.Favorite)

        if (sessions.isEmpty()) {
            EmptyHint(
                "No training yet",
                "Log a run, a football match or a gym session. Strava archive import lives on the web.",
            )
        } else {
            sessions.take(visibleCount).forEach { session ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { detail = session },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
                ) {
                    Box(
                        Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(tagColor(typeColorName(session.type))),
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = session.title ?: typeLabel(session.type),
                            style = MaterialTheme.typography.bodyMedium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = buildString {
                                session.startedAt?.let { append(dateLabel(it)) }
                                when (session.source) {
                                    "strava-csv" -> append(" · Strava")
                                    "garmin-json", "garmin-api" -> append(" · Garmin")
                                }
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = "${session.durationMinutes} min",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        session.distanceKm?.let {
                            Text(
                                text = "%.1f km".format(it),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            if (sessions.size > visibleCount) {
                TextButton(
                    onClick = { visibleCount += 20 },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Show ${minOf(20, sessions.size - visibleCount)} more")
                }
            }
        }
    }

    if (addOpen) {
        AddTrainingDialog(
            onDismiss = { addOpen = false },
            onSave = { type, title, startedAt, minutes, km, notes ->
                vm.addPtSession(type, title, startedAt, minutes, km, notes)
            },
        )
    }

    detail?.let { session ->
        SessionDetailDialog(
            session = session,
            onDismiss = { detail = null },
            onDelete = {
                deleteTarget = session
                detail = null
            },
        )
    }

    deleteTarget?.let { session ->
        ConfirmDeleteDialog(
            title = "Delete session?",
            body = session.title ?: typeLabel(session.type),
            onDismiss = { deleteTarget = null },
            onConfirm = { vm.deletePtSession(session.id) },
        )
    }
}
