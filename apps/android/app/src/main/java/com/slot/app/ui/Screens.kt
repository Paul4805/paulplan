package com.slot.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.slot.app.core.design.Tokens
import com.slot.app.data.ClassSlot
import com.slot.app.data.SlotViewModel
import com.slot.app.data.StudySession
import com.slot.app.data.Subject
import com.slot.app.data.TaskItem
import com.slot.app.focus.FocusTimer
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.util.Calendar
import java.util.Date

private fun isToday(date: Date?): Boolean {
    if (date == null) return false
    val then = Calendar.getInstance().apply { time = date }
    val now = Calendar.getInstance()
    return then.get(Calendar.YEAR) == now.get(Calendar.YEAR) &&
        then.get(Calendar.DAY_OF_YEAR) == now.get(Calendar.DAY_OF_YEAR)
}

private fun sumMinutes(sessions: List<StudySession>): Int =
    sessions.filter { isToday(it.startedAt) }.sumOf { it.durationMinutes }

@Composable
fun TodayScreen(
    vm: SlotViewModel,
    onOpenSubjects: () -> Unit,
    onOpenFocus: () -> Unit,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val subjects by vm.subjects.collectAsStateWithLifecycle()
    val classes by vm.classes.collectAsStateWithLifecycle()
    val tasks by vm.tasks.collectAsStateWithLifecycle()
    val sessions by vm.sessions.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()

    val subjectById = subjects.associateBy { it.id }

    fun entryLabel(slot: ClassSlot): String =
        slot.subjectId?.let { subjectById[it]?.name } ?: slot.title ?: "Entry"

    val now = LocalTime.now()
    val nowMinutes = now.hour * 60 + now.minute
    val today = LocalDate.now().dayOfWeek.value

    val todays = if (termActive(profile)) {
        classes.filter { occursOn(it, LocalDate.now()) }.sortedBy { it.startMinutes }
    } else {
        emptyList()
    }
    val termNotice = termMessage(profile)
    val current = todays.firstOrNull { nowMinutes in it.startMinutes until it.endMinutes }
    val next = todays.firstOrNull { it.startMinutes > nowMinutes }
    val open = tasks.filter { it.status != "done" }
    val upNext = open.sortedBy { it.dueAt?.time ?: Long.MAX_VALUE }.take(5)
    val dueSoonCount = open.count { task ->
        val due = task.dueAt ?: return@count false
        due.time <= System.currentTimeMillis() + 3 * 24 * 60 * 60 * 1000L
    }
    val studied = sumMinutes(sessions)
    val minuteOfDay = nowMinutes

    var taskOpen by remember { mutableStateOf(false) }
    var taskOptions by remember { mutableStateOf<TaskItem?>(null) }
    var taskDelete by remember { mutableStateOf<TaskItem?>(null) }
    var classOpen by remember { mutableStateOf(false) }
    var entryKind by remember { mutableStateOf("class") }

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(Tokens.Space.s4),
        verticalArrangement = Arrangement.spacedBy(Tokens.Space.s4),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(
                    text = when {
                        now.hour < 12 -> "Good morning."
                        now.hour < 17 -> "Good afternoon."
                        else -> "Good evening."
                    },
                    style = MaterialTheme.typography.headlineSmall,
                )
                Text(
                    text = shortDateLabel(Date()),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
                ActionMenuButton(
                    label = "More",
                    outlined = true,
                    items = listOf(
                        "Focus" to onOpenFocus,
                        "Subjects" to onOpenSubjects,
                        "Settings" to onOpenSettings,
                    ),
                )
                ActionMenuButton(
                    label = "+ New",
                    items = listOf(
                        "Task" to { taskOpen = true },
                        "Class" to {
                            entryKind = "class"
                            classOpen = true
                        },
                        "Event" to {
                            entryKind = "event"
                            classOpen = true
                        },
                    ),
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3)) {
            StatCard(
                label = "Now",
                value = current?.let { entryLabel(it) }
                    ?: next?.let { entryLabel(it) }
                    ?: "Free",
                hint = current?.let { "until ${minutesLabel(it.endMinutes)}" }
                    ?: next?.let { "in ${it.startMinutes - minuteOfDay} min" }
                    ?: "Nothing scheduled",
                modifier = Modifier.weight(1f),
                icon = Icons.Filled.PlayArrow,
            )
            StatCard(
                label = "Open tasks",
                value = open.size.toString(),
                hint = "${if (dueSoonCount > 0) "$dueSoonCount due soon · " else ""}$studied min studied",
                modifier = Modifier.weight(1f),
                icon = Icons.Filled.CheckCircle,
            )
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        SectionTitle("Today's schedule", icon = Icons.Filled.DateRange)
        if (termNotice != null) {
            EmptyHint("Out of term", "$termNotice Adjust the dates on the web dashboard in Settings.")
        } else if (todays.isEmpty()) {
            EmptyHint("Nothing scheduled", "Add weekly classes, or drop in a one-off event.")
        } else {
            todays.forEach { slot ->
                val subject = slot.subjectId?.let { subjectById[it] }
                val dotColor = slot.color?.let { tagColor(it) } ?: subject?.let { tagColor(it.color) }
                    ?: MaterialTheme.colorScheme.primary
                val active = slot.startMinutes <= nowMinutes && nowMinutes < slot.endMinutes
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.Top,
                ) {
                    Text(
                        text = minutesLabel(slot.startMinutes),
                        modifier = Modifier.width(44.dp).padding(top = Tokens.Space.s3),
                        textAlign = TextAlign.End,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Column(
                        modifier = Modifier.padding(horizontal = Tokens.Space.s2),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(
                            Modifier
                                .padding(top = Tokens.Space.s3)
                                .size(8.dp)
                                .clip(CircleShape)
                                .background(dotColor),
                        )
                        Box(
                            Modifier
                                .padding(top = Tokens.Space.s1)
                                .width(1.dp)
                                .height(48.dp)
                                .background(MaterialTheme.colorScheme.outlineVariant),
                        )
                    }
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .padding(bottom = Tokens.Space.s2)
                            .clip(RoundedCornerShape(Tokens.Radius.card))
                            .background(dotColor.copy(alpha = 0.10f))
                            .border(
                                1.dp,
                                if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                                RoundedCornerShape(Tokens.Radius.card),
                            )
                            .padding(Tokens.Space.s3),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Text(
                                text = entryLabel(slot),
                                style = MaterialTheme.typography.bodyMedium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                            if (active) {
                                Text(
                                    "NOW",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }
                        }
                        Text(
                            text = listOfNotNull(
                                "${minutesLabel(slot.startMinutes)} - ${minutesLabel(slot.endMinutes)}",
                                slot.room?.takeIf { it.isNotBlank() },
                            ).joinToString(" - "),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        SectionTitle("Open tasks", icon = Icons.Filled.CheckCircle)
        if (upNext.isEmpty()) {
            EmptyHint("No open tasks", "Everything is done. Add one when something comes up.")
        } else {
            upNext.forEach { task ->
                TaskRow(
                    task = task,
                    subject = task.subjectId?.let { subjectById[it] },
                    onToggle = { vm.setTaskStatus(task.id, if (task.status == "done") "todo" else "done") },
                    onClick = { vm.setTaskStatus(task.id, if (task.status == "done") "todo" else "done") },
                    onLongClick = { taskOptions = task },
                )
            }
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    }

    if (taskOpen) {
        AddTaskDialog(
            subjects = subjects,
            onDismiss = { taskOpen = false },
            onSave = { title, subjectId, dueAt, priority, remind ->
                vm.addTask(title, "", subjectId, dueAt, priority, "todo", remind)
            },
        )
    }

    if (classOpen) {
        AddEntryDialog(
            subjects = subjects,
            defaultKind = entryKind,
            onDismiss = { classOpen = false },
            onSave = { kind, subjectId, title, color, day, start, end, room, date ->
                vm.addEntry(kind, subjectId, title, color, day, start, end, room, date)
            },
        )
    }

    taskOptions?.let { task ->
        TaskOptionsDialog(
            task = task,
            onDismiss = { taskOptions = null },
            onPriority = { vm.setTaskPriority(task.id, it) },
            onDelete = { taskDelete = task },
        )
    }

    taskDelete?.let { task ->
        ConfirmDeleteDialog(
            title = "Delete task?",
            body = task.title,
            onDismiss = { taskDelete = null },
            onConfirm = { vm.deleteTask(task.id) },
        )
    }
}

@Composable
fun TimetableScreen(vm: SlotViewModel, modifier: Modifier = Modifier) {
    val subjects by vm.subjects.collectAsStateWithLifecycle()
    val classes by vm.classes.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    val subjectById = subjects.associateBy { it.id }

    var view by rememberSaveable { mutableStateOf("month") }
    var monthAnchor by remember { mutableStateOf(YearMonth.now()) }
    var selectedDateString by rememberSaveable { mutableStateOf(LocalDate.now().toString()) }
    var classOpen by remember { mutableStateOf(false) }
    var entryKind by remember { mutableStateOf("class") }
    var deleteTarget by remember { mutableStateOf<ClassSlot?>(null) }
    var newSubjectOpen by remember { mutableStateOf(false) }

    val dateOptions = remember { (0..6).map { LocalDate.now().plusDays(it.toLong()) } }
    val selectedDate = runCatching { LocalDate.parse(selectedDateString) }
        .getOrDefault(LocalDate.now())

    fun entryLabel(slot: ClassSlot): String =
        slot.subjectId?.let { subjectById[it]?.name } ?: slot.title ?: "Entry"

    fun dateChip(date: LocalDate): String = "${dayLabel(date.dayOfWeek.value)} ${date.dayOfMonth}"

    val termNotice = termMessage(profile)
    val slots = if (termActive(profile)) {
        classes.filter { occursOn(it, selectedDate) }.sortedBy { it.startMinutes }
    } else {
        emptyList()
    }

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
            Text("Timetable", style = MaterialTheme.typography.headlineSmall)
            ActionMenuButton(
                label = "+ Add",
                items = listOf(
                    "Class" to {
                        entryKind = "class"
                        classOpen = true
                    },
                    "Event" to {
                        entryKind = "event"
                        classOpen = true
                    },
                    "Subject" to { newSubjectOpen = true },
                ),
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
            listOf("day" to "Day", "month" to "Month").forEach { (value, label) ->
                FilterChip(
                    selected = view == value,
                    onClick = { view = value },
                    label = { Text(label) },
                )
            }
        }

        if (view == "day") {
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
        ) {
            dateOptions.forEach { date ->
                FilterChip(
                    selected = selectedDate == date,
                    onClick = { selectedDateString = date.toString() },
                    label = { Text(dateChip(date)) },
                )
            }
        }

        if (termNotice != null) {
            EmptyHint("Out of term", "$termNotice Adjust the dates on the web dashboard in Settings.")
        } else if (slots.isEmpty()) {
            EmptyHint("Nothing on ${dateChip(selectedDate)}", "Add a class, or pick another day.")
        } else {
            slots.forEach { slot ->
                val subject = slot.subjectId?.let { subjectById[it] }
                val dotColor = slot.color?.let { tagColor(it) } ?: subject?.let { tagColor(it.color) }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
                            if (dotColor != null) {
                                Text(
                                    "\u25CF",
                                    color = dotColor,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                            Text(
                                text = entryLabel(slot),
                                style = MaterialTheme.typography.bodyLarge,
                            )
                        }
                        Text(
                            text = buildString {
                                append(minutesLabel(slot.startMinutes))
                                append(" - ")
                                append(minutesLabel(slot.endMinutes))
                                slot.room?.takeIf { it.isNotBlank() }?.let { append(" - ").append(it) }
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    TextButton(onClick = { deleteTarget = slot }) { Text("Remove") }
                }
            }
        }

        Spacer(Modifier.height(Tokens.Space.s2))
        Text(
            "Showing the next 7 days. Dated events appear only on their date; weekly classes repeat.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        } else {
            MonthGrid(
                anchor = monthAnchor,
                classes = classes,
                subjectById = subjectById,
                onPrevious = { monthAnchor = monthAnchor.minusMonths(1) },
                onNext = { monthAnchor = monthAnchor.plusMonths(1) },
                onSelect = { date ->
                    selectedDateString = date.toString()
                    view = "day"
                },
            )
        }
    }

    if (classOpen) {
        AddEntryDialog(
            subjects = subjects,
            defaultKind = entryKind,
            onDismiss = { classOpen = false },
            onSave = { kind, subjectId, title, color, day, start, end, room, date ->
                vm.addEntry(kind, subjectId, title, color, day, start, end, room, date)
                if (date != null) selectedDateString = date
            },
        )
    }

    if (newSubjectOpen) {
        AddSubjectDialog(
            onDismiss = { newSubjectOpen = false },
            onSave = { name, code, color, teacher, room, target ->
                vm.addSubject(name, code, color, teacher, room, target)
            },
        )
    }

    deleteTarget?.let { slot ->
        ConfirmDeleteDialog(
            title = "Remove class?",
            body = "${entryLabel(slot)} on ${dayLabel(slot.dayOfWeek)} at ${minutesLabel(slot.startMinutes)}.",
            onDismiss = { deleteTarget = null },
            onConfirm = { vm.deleteClass(slot.id) },
        )
    }
}

@Composable
private fun MonthGrid(
    anchor: YearMonth,
    classes: List<ClassSlot>,
    subjectById: Map<String, Subject>,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
    onSelect: (LocalDate) -> Unit,
) {
    val first = anchor.atDay(1)
    val start = first.with(java.time.DayOfWeek.MONDAY)
    val days = (0 until 42).map { start.plusDays(it.toLong()) }

    Column(verticalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = onPrevious) { Text("‹") }
            Text(
                anchor.month.name.lowercase().replaceFirstChar { it.uppercase() } + " ${anchor.year}",
                style = MaterialTheme.typography.titleMedium,
            )
            TextButton(onClick = onNext) { Text("›") }
        }

        Row(modifier = Modifier.fillMaxWidth()) {
            DAY_LABELS.forEach { label ->
                Text(
                    label,
                    modifier = Modifier.weight(1f),
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        for (week in 0 until 6) {
            Row(modifier = Modifier.fillMaxWidth()) {
                for (dayIndex in 0 until 7) {
                    val date = days[week * 7 + dayIndex]
                    val inMonth = date.month == anchor.month
                    val today = date == LocalDate.now()
                    val entries = classes.filter { occursOn(it, date) }
                    val base = Modifier
                        .weight(1f)
                        .height(56.dp)
                        .padding(1.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .border(
                            0.5.dp,
                            MaterialTheme.colorScheme.outline.copy(alpha = if (inMonth) 0.55f else 0.18f),
                            RoundedCornerShape(8.dp),
                        )
                        .clickable { onSelect(date) }
                    Box(
                        modifier = if (today) {
                            base.background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))
                        } else {
                            base
                        },
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(Tokens.Space.s1),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Text(
                                date.dayOfMonth.toString(),
                                style = MaterialTheme.typography.labelSmall,
                                color = when {
                                    today -> MaterialTheme.colorScheme.primary
                                    inMonth -> MaterialTheme.colorScheme.onSurface
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                },
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                                entries.take(3).forEach { slot ->
                                    val subject = slot.subjectId?.let { subjectById[it] }
                                    val color = slot.color?.let { tagColor(it) }
                                        ?: subject?.let { tagColor(it.color) }
                                        ?: MaterialTheme.colorScheme.primary
                                    Box(
                                        Modifier
                                            .size(4.dp)
                                            .clip(CircleShape)
                                            .background(color),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        Text(
            "Tap a day to open it. Dots show scheduled entries.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
fun TasksScreen(vm: SlotViewModel, modifier: Modifier = Modifier) {
    val subjects by vm.subjects.collectAsStateWithLifecycle()
    val tasks by vm.tasks.collectAsStateWithLifecycle()
    val subjectById = subjects.associateBy { it.id }

    var filter by rememberSaveable { mutableStateOf("open") }
    var taskOpen by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<TaskItem?>(null) }
    var optionsTarget by remember { mutableStateOf<TaskItem?>(null) }

    val shown = tasks.filter {
        when (filter) {
            "open" -> it.status != "done"
            else -> it.status == filter
        }
    }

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
            Text("Tasks", style = MaterialTheme.typography.headlineSmall)
            Button(onClick = { taskOpen = true }) { Text("New") }
        }

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
        ) {
            listOf(
                "open" to "Open",
                "doing" to "Doing",
                "todo" to "To do",
                "done" to "Done",
            ).forEach { (value, label) ->
                FilterChip(
                    selected = filter == value,
                    onClick = { filter = value },
                    label = { Text(label) },
                )
            }
        }

        if (shown.isEmpty()) {
            EmptyHint("Nothing here", "Add a task, or switch the filter.")
        } else {
            shown.forEach { task ->
                Column {
                    TaskRow(
                        task = task,
                        subject = task.subjectId?.let { subjectById[it] },
                        onToggle = {
                            vm.setTaskStatus(task.id, if (task.status == "done") "todo" else "done")
                        },
                        onClick = {
                            val next = when (task.status) {
                                "todo" -> "doing"
                                "doing" -> "done"
                                else -> "todo"
                            }
                            vm.setTaskStatus(task.id, next)
                        },
                        onLongClick = { optionsTarget = task },
                    )
                }
            }
        }
    }

    if (taskOpen) {
        AddTaskDialog(
            subjects = subjects,
            onDismiss = { taskOpen = false },
            onSave = { title, subjectId, dueAt, priority, remind ->
                vm.addTask(title, "", subjectId, dueAt, priority, "todo", remind)
            },
        )
    }

    deleteTarget?.let { task ->
        ConfirmDeleteDialog(
            title = "Delete task?",
            body = task.title,
            onDismiss = { deleteTarget = null },
            onConfirm = { vm.deleteTask(task.id) },
        )
    }

    optionsTarget?.let { task ->
        TaskOptionsDialog(
            task = task,
            onDismiss = { optionsTarget = null },
            onPriority = { vm.setTaskPriority(task.id, it) },
            onDelete = { deleteTarget = task },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FocusScreen(vm: SlotViewModel, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    FocusTimer.load(context)
    val timer by FocusTimer.state.collectAsStateWithLifecycle()

    val subjects by vm.subjects.collectAsStateWithLifecycle()
    val sessions by vm.sessions.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    val subjectById = subjects.associateBy { it.id }

    LaunchedEffect(Unit) {
        FocusTimer.ensureService(context)
    }

    val focusMinutes = profile.focusMinutes
    val shortMinutes = profile.shortMinutes
    val todaySessions = sessions.filter { isToday(it.startedAt) }
    val total = (timer.minutes * 60).coerceAtLeast(1)
    val progress = 1f - timer.remainingSec.toFloat() / total.toFloat()
    val focusPresets = listOf(15, 25, 45, 60)
    val breakPresets = listOf(3, 5, 10, 15)
    val activePresets = if (timer.phase == "focus") focusPresets else breakPresets
    val activeMinutes = if (timer.phase == "focus") focusMinutes else shortMinutes
    val phaseHint = if (timer.phase == "focus") "Deep work" else "Quick reset"
    var customTarget by remember { mutableStateOf<String?>(null) }
    var customText by remember { mutableStateOf("") }

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(Tokens.Space.s4),
        verticalArrangement = Arrangement.spacedBy(Tokens.Space.s4),
    ) {
        Text("Focus", style = MaterialTheme.typography.headlineSmall)

        Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
            listOf("focus" to "Focus", "short" to "Break").forEach { (value, label) ->
                FilterChip(
                    selected = timer.phase == value,
                    onClick = {
                        FocusTimer.setPhase(context, value, focusMinutes, shortMinutes)
                    },
                    label = { Text(label) },
                )
            }
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Tokens.Space.s3),
        ) {
            Text(
                text = "%02d:%02d".format(timer.remainingSec / 60, timer.remainingSec % 60),
                style = MaterialTheme.typography.headlineLarge,
            )
            ProgressBar(progress, modifier = Modifier.padding(horizontal = Tokens.Space.s6))
            Text(
                "${if (timer.running) "Counting down" else "Paused"} · $phaseHint",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            CrystalCluster(
                progress = progress,
                running = timer.running,
                phase = timer.phase,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(104.dp),
            )

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(Tokens.Space.s1),
            ) {
                Text(
                    if (timer.phase == "focus") "Focus length" else "Break length",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
                    verticalArrangement = Arrangement.spacedBy(Tokens.Space.s1),
                ) {
                    activePresets.forEach { minutes ->
                        FilterChip(
                            selected = activeMinutes == minutes,
                            onClick = {
                                if (timer.phase == "focus") {
                                    vm.setFocusMinutes(minutes)
                                    if (!timer.running) {
                                        FocusTimer.setPhase(context, "focus", minutes, shortMinutes)
                                    }
                                } else {
                                    vm.setBreakMinutes(minutes)
                                    if (!timer.running) {
                                        FocusTimer.setPhase(context, "short", focusMinutes, minutes)
                                    }
                                }
                            },
                            label = { Text("${minutes}m") },
                        )
                    }
                    FilterChip(
                        selected = activeMinutes !in activePresets,
                        onClick = {
                            customTarget = if (timer.phase == "focus") "focus" else "short"
                        },
                        label = {
                            Text(
                                if (activeMinutes in activePresets) "Custom…"
                                else "${activeMinutes}m",
                            )
                        },
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2)) {
                Button(
                    onClick = {
                        if (timer.running) {
                            FocusTimer.pause(context)
                        } else {
                            FocusTimer.start(
                                context = context,
                                phase = timer.phase,
                                subjectId = timer.subjectId,
                                focusMinutes = focusMinutes,
                                shortMinutes = shortMinutes,
                            )
                        }
                    },
                ) {
                    Text(if (timer.running) "Pause" else "Start")
                }
                OutlinedButton(onClick = { FocusTimer.reset(context) }) { Text("Reset") }
                OutlinedButton(onClick = { FocusTimer.skip(context) }) { Text("Skip") }
            }
        }

        SectionTitle("Subject")
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
        ) {
            FilterChip(
                selected = timer.subjectId == null,
                onClick = { FocusTimer.setSubject(context, null) },
                label = { Text("None") },
            )
            subjects.forEach { subject ->
                FilterChip(
                    selected = timer.subjectId == subject.id,
                    onClick = { FocusTimer.setSubject(context, subject.id) },
                    label = { Text(subject.name) },
                )
            }
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        SectionTitle("Today - ${todaySessions.sumOf { it.durationMinutes }} min")
        if (todaySessions.isEmpty()) {
            EmptyHint("No sessions yet", "Start the timer, or log one from a subject.")
        } else {
            todaySessions.forEach { session ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Tokens.Space.s2),
                ) {
                    Text(
                        text = subjectById[session.subjectId]?.name ?: "Unassigned",
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        text = "${session.durationMinutes} min",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }

    customTarget?.let { target ->
        val isFocus = target == "focus"
        AlertDialog(
            onDismissRequest = { customTarget = null },
            title = { Text(if (isFocus) "Focus length" else "Break length") },
            text = {
                OutlinedTextField(
                    value = customText,
                    onValueChange = { value -> customText = value.filter(Char::isDigit).take(3) },
                    label = { Text("Minutes (1-180)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val minutes = customText.toIntOrNull()?.coerceIn(1, 180)
                        if (minutes != null) {
                            if (isFocus) {
                                vm.setFocusMinutes(minutes)
                                if (!timer.running && timer.phase == "focus") {
                                    FocusTimer.setPhase(context, "focus", minutes, shortMinutes)
                                }
                            } else {
                                vm.setBreakMinutes(minutes)
                                if (!timer.running && timer.phase == "short") {
                                    FocusTimer.setPhase(context, "short", focusMinutes, minutes)
                                }
                            }
                            customTarget = null
                            customText = ""
                        }
                    },
                    enabled = customText.toIntOrNull()?.let { it in 1..180 } == true,
                ) { Text("Set") }
            },
            dismissButton = {
                TextButton(onClick = { customTarget = null }) { Text("Cancel") }
            },
        )
    }
}
