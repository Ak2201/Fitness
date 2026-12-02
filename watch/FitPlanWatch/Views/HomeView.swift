import FitPlanCore
import SwiftUI

/// Start screen: the workout in progress, the plan's next session, an empty workout and your routines.
struct HomeView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        List {
            if let open = model.home?.open {
                Section("In progress") {
                    Button {
                        Task { await model.open(workoutId: open.id) }
                    } label: {
                        Label(open.name, systemImage: "play.fill").foregroundStyle(Color.brand)
                    }
                }
            } else {
                if let next = model.home?.upNext {
                    Section(next.isToday ? "Today" : "Up next") {
                        Button {
                            Task { await model.start(.session(next.sessionId)) }
                        } label: {
                            VStack(alignment: .leading) {
                                Text(next.name).bold()
                                Text("\(next.exercises) exercises").font(.footnote).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
                Section {
                    Button {
                        Task { await model.start(.empty) }
                    } label: {
                        Label("Empty workout", systemImage: "plus")
                    }
                }
                ForEach(folders, id: \.name) { folder in
                    Section(folder.name) {
                        ForEach(folder.routines) { r in
                            Button {
                                Task { await model.start(.routine(r.id)) }
                            } label: {
                                VStack(alignment: .leading) {
                                    Text(r.name)
                                    Text("\(r.exercises) exercises").font(.footnote).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }
            }
            if model.pendingSets > 0 {
                Text("\(model.pendingSets) set\(model.pendingSets == 1 ? "" : "s") waiting to send").font(.footnote).foregroundStyle(.orange)
            }
            if let m = model.message {
                Text(m).font(.footnote).foregroundStyle(.red)
            }
            Button("Refresh") { Task { await model.loadHome() } }
                .font(.footnote)
        }
        .navigationTitle("FitPlan")
        .disabled(model.busy)
        .overlay { if model.busy { ProgressView() } }
    }

    private var folders: [(name: String, routines: [RoutineItem])] {
        let routines = model.home?.routines ?? []
        var order: [String] = []
        var groups: [String: [RoutineItem]] = [:]
        for r in routines {
            let name = r.folder ?? "My routines"
            if groups[name] == nil { order.append(name) }
            groups[name, default: []].append(r)
        }
        return order.map { ($0, groups[$0]!) }
    }
}
